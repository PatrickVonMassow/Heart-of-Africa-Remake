// The four-eyes gate on mechanisms, pinned at its decision layer (point 377).
//
// Every case here is a state the rule has actually been in: a guard changed and
// nobody reviewed it (the pre-push gate, which then turned out to wave through
// the files this repo measures in its unit layer), a review by the model that
// wrote the thing, a refusal that must not be treated as advice, and the twenty-
// odd guards that predate the gate and owe nothing.
import { describe, it, expect } from 'vitest'
import { resolve } from 'node:path'
import { BLIND_PARALLEL,
  BLOCKING_VERDICT,
  CONTRIBUTION_DISPOSITION_KIND,
  AUTHORSHIP_CHECK_SINCE,
  VERIFIED_REVIEWER_SINCE,
  evaluateMechanismReview,
  formatArgErrors,
  formatMechanismReviewVerdict,
  handoverChainFor,
  independentReviewProblem,
  isMechanismPath,
  KNOWN_FLAGS,
  ledgerPathFrom,
  LEDGER_RELATIVE_PATH,
  MERGE_ACCOUNTING_SINCE,
  MODE_REQUIRED_SINCE,
  mechanismPathsIn,
  mergeProblem,
  modelFromTrailers,
  modelVendor,
  modelsFromTrailers,
  MODES,
  nearestFlag,
  parseArgs,
  parseModel,
  receiptBalances,
  reviewRecordWellFormed,
  reviewIdentityProblem,
  resolveMergePolicy,
  sameModel,
  validateMode,
  validatePass,
  validateRecord,
  verifiedPlannerPasses,
  VERDICTS } from './mechanism-review-core.mjs'
import { readState, writeState } from './lane-switch-core.mjs'
import { CROSS, LANES, LEGACY, MAIN, SCARCE, TEST_FOREIGN_MODELS, VENDORS, trailerFor } from './model-lanes.mjs'

/** A lane spelling as a literal regex fragment. */
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const SCARCE_OFF = readState(JSON.stringify(writeState('off', { why: 'test capacity exhausted', by: 'test', now: 1 })))

const SCRIPTS = [
  'mechanism-review-guard.mjs',
  'mechanism-review-core.mjs',
  'mechanism-review.mjs',
  'render-verify-guard.mjs',
  'render-verify-core.mjs',
  'render-verify-state.mjs',
  'pre-push-gate.mjs',
  'pre-push-gate-core.mjs',
  'notify.mjs',
  'balance.mjs',
]
const opts = { scriptFiles: SCRIPTS }

describe('isMechanismPath', () => {
  it('catches the guards, their cores and their tests', () => {
    for (const p of [
      'scripts/render-verify-guard.mjs',
      'scripts/render-verify-core.mjs',
      'scripts/model-guard-core.test.mjs',
      'scripts/tasks-archive-guard.mjs',
    ]) {
      expect(isMechanismPath(p, opts), p).toBe(true)
    }
  })

  it('catches the gates and the versioned git hooks', () => {
    expect(isMechanismPath('scripts/pre-push-gate.mjs', opts)).toBe(true)
    expect(isMechanismPath('scripts/pre-push-gate-core.mjs', opts)).toBe(true)
    expect(isMechanismPath('scripts/git-hooks/pre-commit', opts)).toBe(true)
    expect(isMechanismPath('scripts/git-hooks/pre-push', opts)).toBe(true)
  })

  it('catches the CLI half that sits BESIDE a guard, by name', () => {
    // mechanism-review.mjs writes the ledger this gate reads; weakening it would
    // defeat the gate just as surely as editing the guard.
    expect(isMechanismPath('scripts/mechanism-review.mjs', opts)).toBe(true)
  })

  it('stops at ONE decoration — the deliberate edge of the "beside one" rule', () => {
    // render-verify-state.mjs is a helper of a guard, but its stem is not the
    // guard's, and walking prefixes to reach it would also sweep in
    // dashboard-state.mjs — routine board tooling. A gate that fires on ordinary
    // edits teaches people to wave it off, so the reach stops here and widening
    // it is an edit of isMechanismPath, in a reviewable diff.
    expect(isMechanismPath('scripts/render-verify-state.mjs', opts)).toBe(false)
  })

  it('strips at most one .test then one -core — repeated suffixes are no decoration (round-5 pass 2)', () => {
    // The repository writes `x-core.mjs` and `x-core.test.mjs` beside
    // `x-guard.mjs` — never `x-core-core.mjs`. An unbounded strip classified
    // that alien name off a guard it does not belong to.
    const files = ['render-verify-guard.mjs']
    expect(isMechanismPath('scripts/render-verify-core.mjs', { scriptFiles: files })).toBe(true)
    expect(isMechanismPath('scripts/render-verify-core.test.mjs', { scriptFiles: files })).toBe(true)
    expect(isMechanismPath('scripts/render-verify-core-core.mjs', { scriptFiles: files })).toBe(false)
    expect(isMechanismPath('scripts/render-verify.test-core.mjs', { scriptFiles: files })).toBe(false)
  })

  it('catches the two files that disarm the chain without matching any name rule', () => {
    // The Stop-chain registration and the spawned-hook proof: deleting one line
    // of the first silently kills any guard, and gutting the second removes the
    // only evidence that the hooks fire at all.
    expect(isMechanismPath('.claude/settings.json', opts)).toBe(true)
    expect(isMechanismPath('scripts/guard-hooks.test.mjs', opts)).toBe(true)
  })

  it('leaves ordinary code, docs and unrelated tooling alone', () => {
    for (const p of [
      'src/render/water.ts',
      'docs/analysis_de/vibe-coding-anleitung.md',
      'scripts/notify.mjs',
      'scripts/balance.mjs',
      'CLAUDE.md',
      'scripts/git-hooks/',
    ]) {
      expect(isMechanismPath(p, opts), p).toBe(false)
    }
  })

  it('does not mistake a mention of a guard core for the guard itself', () => {
    // Without a sibling listing the "beside one" rule cannot fire, and inventing
    // a match would have the gate demand reviews for unrelated helpers.
    expect(isMechanismPath('scripts/mechanism-review.mjs', { scriptFiles: [] })).toBe(false)
    expect(isMechanismPath('scripts/render-verify-guard.mjs', { scriptFiles: [] })).toBe(true)
  })

  it('accepts Windows-style separators, which is what git-on-Windows can hand it', () => {
    expect(isMechanismPath('scripts\\model-guard.mjs', opts)).toBe(true)
  })

  // ROUND-1 PASS 1: normalizing every backslash to `/` mutated legal POSIX
  // path bytes — `scripts/foo\bar-guard.mjs` became a two-segment path no rule
  // matched, so a guard NAMED with a backslash evaded the gate entirely.
  it('classifies a guard whose name carries a backslash, judged on its raw bytes', () => {
    expect(isMechanismPath('scripts/foo\\bar-guard.mjs', opts)).toBe(true)
  })

  it('classifies a guard whose name carries other exotic bytes — the class is any-but-slash', () => {
    expect(isMechanismPath('scripts/we ird-guard.mjs', opts)).toBe(true)
    expect(isMechanismPath('scripts/we�ird-gate.mjs', opts)).toBe(true)
  })

  it('still leaves an ordinary backslash-named script alone', () => {
    expect(isMechanismPath('scripts/foo\\bar.mjs', opts)).toBe(false)
  })

  it('hands back the caller’s own byte spelling, never a normalized double', () => {
    // The accounting downstream compares path SPELLINGS byte-exactly.
    expect(mechanismPathsIn(['scripts/foo\\bar-guard.mjs', 'scripts/x-guard.mjs'], opts)).toEqual([
      'scripts/foo\\bar-guard.mjs',
      'scripts/x-guard.mjs',
    ])
  })

  it('filters a commit file list down to the mechanism paths', () => {
    expect(
      mechanismPathsIn(['src/ui/Hud.tsx', 'scripts/pre-push-gate.mjs', 'README.md'], opts),
    ).toEqual(['scripts/pre-push-gate.mjs'])
  })

  it('does not turn a ledger-only evidence append into recursive review debt', () => {
    expect(isMechanismPath(LEDGER_RELATIVE_PATH, opts)).toBe(false)
    expect(mechanismPathsIn([LEDGER_RELATIVE_PATH], opts)).toEqual([])
  })
})

describe('ledger rows read through the lane registry (point 1393)', () => {
  const crossTrailer = (name) => `${name} <${VENDORS[CROSS.vendor].trailerAddress}>`
  const mainTrailer = (name) => `${name} <${VENDORS[MAIN.vendor].trailerAddress}>`

  it('resolves an old record written under retired names unchanged', () => {
    // A landed row as the ledger holds it: retired reviewer name, retired author
    // trailer, a former handover spelling. Ledgers are never rewritten.
    const old = { model: CROSS.retired[2], authoredBy: mainTrailer(MAIN.retired[1]) }
    expect(independentReviewProblem(old, { authorModels: [old.authoredBy] })).toBe('')
    expect(modelVendor(old.model)).toBe(CROSS.vendor)
    expect(sameModel(old.model, CROSS.displayName)).toBe(true)
    expect(sameModel(old.authoredBy, trailerFor('main'))).toBe(true)
    const legacyHandover = Object.keys(LEGACY.handovers).find((key) => LEGACY.handovers[key] === 'cross-authored')
    const viaLegacy = independentReviewProblem(
      { model: MAIN.retired[0], handover: legacyHandover },
      { authorModels: [crossTrailer(CROSS.retired[0]), mainTrailer(SCARCE.retired[1])] },
    )
    const viaCurrent = independentReviewProblem(
      { model: MAIN.retired[0], handover: 'cross-authored' },
      { authorModels: [crossTrailer(CROSS.retired[0]), mainTrailer(SCARCE.retired[1])] },
    )
    expect(viaLegacy).toBe(viaCurrent)
    expect(viaCurrent).toBe('')
  })

  it('keeps old outage handovers and fallback reviewers readable', () => {
    const authors = { authorModels: [MAIN.trailerName, SCARCE.trailerName] }
    const model = MAIN.fallback.displayName
    for (const handover of ['cross-unavailable', ...Object.keys(LEGACY.handovers).filter(
      (alias) => LEGACY.handovers[alias] === 'cross-unavailable',
    )]) {
      expect(independentReviewProblem({ model, handover }, authors)).toBe('')
      expect(independentReviewProblem({
        model,
        handover,
        handoverChain: [SCARCE.displayName, MAIN.displayName, model],
      }, authors)).toBe('')
    }
    expect(independentReviewProblem({ model, handover: 'cross-authored' }, {
      authorModels: [CROSS.trailerName, ...authors.authorModels],
    })).toBe('')
    expect(handoverChainFor('cross-unavailable')).toEqual([])
    expect(handoverChainFor('cross-authored')).toEqual([MAIN.displayName, SCARCE.displayName])
  })

  it('keeps resolving a record after the cross lane is moved to a new model id', () => {
    // A synthetic registry in which the cross lane's model id changed and the old id
    // moved into `retired` — the data change model-lanes.mjs prescribes for a switch.
    const nextId = `${CROSS.familyWords[0]}-next`
    const registry = LANES.map((record) =>
      record.role === 'cross' ? { ...record, modelId: nextId, retired: [...record.retired, record.modelId] } : record,
    )
    expect(sameModel(CROSS.modelId, nextId, registry)).toBe(true)
    expect(sameModel(CROSS.retired[2], nextId, registry)).toBe(true)
    expect(modelVendor(nextId, registry)).toBe(CROSS.vendor)
    expect(parseModel(CROSS.modelId, registry).family).toBe('cross')
    expect(sameModel(nextId, MAIN.displayName, registry)).toBe(false)
    expect(handoverChainFor('cross-authored', undefined, registry)).toEqual(handoverChainFor('cross-authored'))
  })
})

describe('model identity', () => {
  it('reads family and version out of a trailer designation', () => {
    // The family is the lane identity the registry resolves (the main fallback is
    // its own identity); the version is the one written.
    expect(parseModel(trailerFor('main-fallback'))).toMatchObject({
      family: 'main-fallback',
      version: MAIN.fallback.displayName.match(/\d+(?:\.\d+)?/)[0],
    })
    expect(parseModel(SCARCE.retired[0])).toMatchObject({ family: 'scarce', version: SCARCE.retired[0].match(/\d+/)[0] })
  })

  it('calls the same model the same, however it was written down', () => {
    expect(sameModel(trailerFor('main'), MAIN.displayName.toLowerCase())).toBe(true)
    expect(sameModel('opus', MAIN.trailerName)).toBe(true)
  })

  // AN API ID WRITES ITS MINOR WITH A DASH AND ITS SNAPSHOT DATE THE SAME WAY, so
  // reading either as a version is how a model stops matching its own human name —
  // and two designations that do not match are two models, i.e. a self-review the
  // ledger would wave through. The dated major-only form is the case the
  // cross-vendor round (cross-vendor review, 01.09.2026) found open on the first fix.
  it('reads a dashed minor as a minor and a dashed snapshot date as neither', () => {
    const versionOf = (name) => name.match(/\d+(?:\.\d+)?/)[0]
    expect(parseModel(MAIN.fallback.modelId)).toMatchObject({ family: 'main-fallback', version: versionOf(MAIN.fallback.displayName) })
    expect(parseModel(SCARCE.modelId)).toMatchObject({ family: 'scarce', version: versionOf(SCARCE.displayName) })
    expect(parseModel(MAIN.retired[4])).toMatchObject({ family: 'main', version: versionOf(MAIN.retired[0]) })
    expect(parseModel(TEST_FOREIGN_MODELS.haikuDatedId)).toMatchObject({ family: 'other:haiku', version: versionOf(TEST_FOREIGN_MODELS.haiku) })
    expect(parseModel(MAIN.retired[3])).toMatchObject({ family: 'main', version: versionOf(MAIN.retired[0]) })
  })

  it('recognises the API id and the human name of one model as the same eyes', () => {
    expect(sameModel(MAIN.fallback.modelId, MAIN.fallback.trailerName)).toBe(true)
    expect(sameModel(SCARCE.modelId, SCARCE.displayName)).toBe(true)
    expect(sameModel(MAIN.retired[4], MAIN.trailerName)).toBe(true)
    expect(sameModel(TEST_FOREIGN_MODELS.haikuDatedId, TEST_FOREIGN_MODELS.haiku)).toBe(true)
    // A released successor IS the same lane as its predecessor (lane-level identity,
    // point 1393): a retired name of a lane never reviews that lane's work.
    expect(sameModel(SCARCE.modelId, SCARCE.retired[0])).toBe(true)
  })

  it('treats a different family or a different version as a different model', () => {
    expect(sameModel(SCARCE.displayName, MAIN.trailerName)).toBe(false)
    expect(sameModel(MAIN.fallback.trailerName, MAIN.trailerName)).toBe(false)
  })

  it('never claims a self-review it cannot prove', () => {
    // A merge commit carries no model trailer. Refusing a review over authorship
    // nobody can read would block a turn on an unanswerable question.
    expect(sameModel('', MAIN.trailerName)).toBe(false)
    expect(sameModel(MAIN.trailerName, '')).toBe(false)
  })

  it('picks the Claude co-author out of a trailer field, ignoring the humans', () => {
    expect(modelFromTrailers(`Patrick von Massow <p@example.com>;${MAIN.trailerName} <n@a.com>`)).toMatch(
      new RegExp(rx(MAIN.trailerName)),
    )
    expect(modelFromTrailers('Patrick von Massow <p@example.com>')).toBe('')
    expect(modelFromTrailers('')).toBe('')
  })

  // POINT 667: Sol authors as well as reviews, so "who wrote this" must read its
  // trailer too — every self-review refusal downstream is built on that answer.
  it('reads a Sol-authored commit as authored, and by ONE model', () => {
    expect(modelFromTrailers(`${CROSS.retired[2]} <${VENDORS[CROSS.vendor].trailerAddress}>`)).toBe(`${CROSS.retired[2]} <${VENDORS[CROSS.vendor].trailerAddress}>`)
    expect(modelsFromTrailers(`Patrick von Massow <p@example.com>;${CROSS.retired[2]} <n@o.com>`)).toEqual([
      `${CROSS.retired[2]} <n@o.com>`,
    ])
    // A HUMAN IS STILL NOT A MODEL, however their address reads (2nd round):
    // the test used to run against the raw trailer, so `<build@sol.example>`
    // made a person a model author — and would refuse their reviewer as a self.
    expect(modelsFromTrailers('Patrick <build@sol.example>')).toEqual([])
    expect(modelFromTrailers('Patrick <build@sol.example>')).toBe('')
    // Both halves of Sol's name are the same model, whichever is written.
    expect(sameModel(`${CROSS.retired[2]} <${VENDORS[CROSS.vendor].trailerAddress}>`, 'Sol')).toBe(true)
    expect(sameModel(CROSS.retired[2], CROSS.retired[2])).toBe(true)
    expect(sameModel(CROSS.retired[2], MAIN.trailerName)).toBe(false)
    // THE RETIRED NAME READS INTO THE LANE IT WAS (point 1061), so the recorded
    // reviews naming it keep judging as the cross lane — and since point 1393 it IS
    // that lane: the version no longer tells a retired name apart from the current one.
    expect(parseModel(CROSS.retired[2])).toMatchObject({ family: 'cross', version: CROSS.retired[2].match(/\d+(?:\.\d+)?/)[0] })
    expect(sameModel(CROSS.retired[2], CROSS.displayName)).toBe(true)
  })

  it('refuses Sol reviewing what Sol authored, and lets Claude review it', () => {
    const record = {
      sha: 'b'.repeat(40),
      verdict: 'merge',
      evidence: 'read the routing core and its cases; the hard-case branch is covered',
      authoredBy: `${CROSS.retired[2]} <${VENDORS[CROSS.vendor].trailerAddress}>`,
      mode: 'review',
    }
    const self = validateRecord({ ...record, model: CROSS.retired[2] })
    expect(self.ok).toBe(false)
    expect(self.errors.join(' ')).toMatch(/SAME-VENDOR REVIEW is refused/)
    expect(validateRecord({ ...record, model: 'Sol' }).ok).toBe(false)
    expect(validateRecord({ ...record, model: MAIN.displayName }).ok).toBe(true)
  })
})

describe('validateRecord', () => {
  const good = {
    sha: 'a'.repeat(40),
    model: CROSS.retired[2],
    verdict: 'merge',
    evidence: 'read the core and the wrapper, ran the spawned-hook cases',
    authoredBy: MAIN.trailerName,
    mode: 'review',
  }

  it('accepts a complete record by the other vendor', () => {
    expect(validateRecord(good)).toEqual({ ok: true, errors: [] })
  })

  it('names every verdict the rule allows', () => {
    expect(VERDICTS).toEqual(['merge', 'merge-with-fixes', 'do-not-merge'])
    for (const verdict of VERDICTS) expect(validateRecord({ ...good, verdict }).ok).toBe(true)
  })

  it('REFUSES a self-review rather than warning about it', () => {
    const r = validateRecord({ ...good, model: MAIN.trailerName })
    expect(r.ok).toBe(false)
    expect(r.errors.join(' ')).toMatch(/SAME-VENDOR REVIEW is refused/)
  })

  it('refuses an unknown verdict, a missing model and a token evidence line', () => {
    expect(validateRecord({ ...good, verdict: 'looks fine' }).ok).toBe(false)
    expect(validateRecord({ ...good, model: '  ' }).ok).toBe(false)
    expect(validateRecord({ ...good, evidence: 'ok' }).ok).toBe(false)
    expect(validateRecord({ ...good, sha: 'not-a-sha' }).ok).toBe(false)
  })

  it('refuses an evidence line that says the reviewer never saw the change', () => {
    // The runner already falls back on such an answer; the recorder must refuse
    // the same sentence typed by hand, or the hole reopens one line lower.
    expect(validateRecord({ ...good, evidence: 'Repository access failed before inspection' }).ok).toBe(false)
    expect(validateRecord({ ...good, evidence: 'I could not read the diff, so nothing was checked' }).ok).toBe(false)
    expect(validateRecord({ ...good, evidence: 'I did not have access to the diff or changed files' }).ok).toBe(false)
    expect(validateRecord({ ...good, evidence: 'the patch was not supplied, so this is not a review' }).ok).toBe(false)
    expect(validateRecord({ ...good, evidence: 'the diff could not be read, so no review took place' }).ok).toBe(false)
    expect(validateRecord({ ...good, evidence: 'I was not able to inspect the diff at all' }).ok).toBe(false)
    expect(
      validateRecord({ ...good, evidence: 'I could not verify the attached change because the repository was unavailable' }).ok,
    ).toBe(false)
    // …while an ordinary finding that merely contains the words is a review.
    expect(validateRecord({ ...good, evidence: 'the guard could not see a renamed file; fixed in the diff' }).ok).toBe(true)
  })

  // THE NET MUST NOT EAT A REVIEW (measured 18.08.2026, point 714 pass 2): a
  // review OF this review tooling describes the tooling's failure modes in the
  // net's own vocabulary, and the verdict it carried was routed to a fallback
  // as "could not see the change". The evidence lines below are the shape of
  // that answer — they open with what was checked, then name defects.
  it('accepts an evidence line whose FINDINGS use the net’s vocabulary', () => {
    for (const evidence of [
      'Checked the full supplied core and CLI-test material; found renames whose destination ends with no patch association while a fictitious file enters the plan',
      'Checked parseDiffHeader and parsePassFiles; found paths whose material was not supplied to any pass and nothing said so',
      'Reviewed the guard end to end; a file the range touched can end up where the diff could not be read by the union check',
    ]) {
      expect(validateRecord({ ...good, evidence }).ok, evidence).toBe(true)
    }
  })

  it('still refuses the same vocabulary where nothing affirms a reading', () => {
    expect(validateRecord({ ...good, evidence: 'no patch arrived with the request, so this judges nothing' }).ok).toBe(false)
    expect(validateRecord({ ...good, evidence: 'without access to the material there was nothing to judge here' }).ok).toBe(false)
  })

  // ROUND-1 PASS-1 FINDING (18.08.2026): the reading verb affirmed a reading
  // whatever followed it, so "Checked nothing; the material was not supplied"
  // shielded its own subject-only admission past the net.
  it('refuses an affirmation whose stated object is NO reading at all', () => {
    for (const evidence of [
      'Checked nothing; the material was not supplied to this run',
      'Reviewed none of it — the diff could not be read',
      'Checked no files, since the patch was not provided',
      'Examined neither half; no access to the repository material',
      // Round-2 pass 1: the numeric spellings of the same empty object.
      'Checked zero files; the material was not supplied',
      'Reviewed 0 files — no access to the diff',
      'Checked not one file; the patch was not provided',
      // Round-3 pass 1: qualifiers between the verb and the zero.
      'Checked exactly 0 files; the material was not supplied',
      'Reviewed only zero of the files; no access to the material',
      'Examined just nothing here — the diff could not be read',
    ]) {
      expect(validateRecord({ ...good, evidence }).ok, evidence).toBe(false)
    }
    // …while a real object keeps the affirmation an affirmation, and the net's
    // vocabulary inside the FINDINGS still describes the code, not the run.
    expect(
      validateRecord({
        ...good,
        evidence: 'Checked the splitter against quoted paths; the patch was not supplied in the failing fixture',
      }).ok,
    ).toBe(true)
  })

  it('refuses a FIRST-PERSON admission even beside an affirmed reading', () => {
    // "I could not read…" speaks about the run, not about the code; a finding
    // does not say "I".
    expect(
      validateRecord({ ...good, evidence: 'Checked the prompt wiring, but I could not read the diff itself' }).ok,
    ).toBe(false)
  })

  it('refuses an evidence line still in its angle brackets, however long', () => {
    // The commands that print a record command for a review still to be done
    // leave `<…>` standing; the length rule alone would wave a long one through.
    expect(validateRecord({ ...good, evidence: '<what the review actually checked>' }).ok).toBe(false)
    expect(validateRecord({ ...good, evidence: 'the <core> was read against its spec' }).ok).toBe(true)
  })

  it('refuses a record whose commit has no readable author model', () => {
    expect(validateRecord({ ...good, authoredBy: '' }).ok).toBe(false)
  })

  it('uses vendor identity over every co-author, including empty and unknown lists', () => {
    expect(reviewIdentityProblem(`${VENDORS[CROSS.vendor].versionedMarkers[0].toUpperCase()}-5.6`, { authorModels: [CROSS.retired[2]] })).toBe('same-vendor')
    expect(reviewIdentityProblem(CROSS.retired[2], { authorModels: [MAIN.trailerName, CROSS.retired[2]] })).toBe('same-vendor')
    expect(reviewIdentityProblem(MAIN.displayName, { authorModels: [CROSS.retired[2], SCARCE.trailerName] })).toBe('same-vendor')
    expect(reviewIdentityProblem(CROSS.retired[2], { authorModels: [] })).toBe('unknown-author')
    expect(reviewIdentityProblem(MAIN.displayName, { authorModels: ['Mystery 9'] })).toBe('unknown-author')
    expect(reviewIdentityProblem(MAIN.displayName, { authorModels: [CROSS.retired[2]] })).toBe('')
  })

  it('lets the gate judge a routed file pass by its authors instead of the range tip', () => {
    const scoped = {
      ...good,
      model: MAIN.displayName,
      authoredBy: MAIN.trailerName,
      authors: [MAIN.trailerName],
      handover: Object.keys(LEGACY.handovers)[1],
      handoverChain: [MAIN.displayName, SCARCE.displayName, MAIN.fallback.displayName],
      pass: '4/16',
      passFiles: 'src/communication/speaking.test.ts',
    }

    // The recorder sees only the reviewed head, while the gate has the file's
    // complete range history. A valid scoped handover must reach that second
    // decision even when the reviewer also authored an unrelated tip commit.
    expect(validateRecord(scoped)).toEqual({ ok: true, errors: [] })
    expect(independentReviewProblem({ model: MAIN.displayName, handover: Object.keys(LEGACY.handovers)[1] }, {
      authorModels: [CROSS.retired[2]],
    })).toBe('')
    expect(independentReviewProblem({ model: MAIN.displayName, handover: Object.keys(LEGACY.handovers)[1] }, {
      authorModels: [CROSS.retired[2], MAIN.trailerName],
    })).not.toBe('')
  })
})

/** A receipt in exactly the shape blind-merge.mjs prints for a balanced union. */
const RECEIPT = '3 A + 2 B entries → 4 union entries (2 merged, 2 only A, 1 only B): every input entry accounted for'

describe('evaluateMechanismReview', () => {
  const commit = (over = {}) => ({
    sha: 'c'.repeat(40),
    subject: 'Give the pre-push gate its fast path',
    at: MERGE_ACCOUNTING_SINCE - 10_000,
    authorModel: MAIN.trailerName,
    files: ['scripts/pre-push-gate-core.mjs'],
    coveringRecordShas: [],
    ...over,
  })
  const record = (over = {}) => {
    const model = over.model ?? CROSS.retired[2]
    const reviewerAuthorship = modelVendor(model) === CROSS.vendor
      ? { status: 'unverified', claimedModel: model, reason: 'external CLI reviewer, no harness transcript' }
      : { status: 'agreement', claimedModel: model, actualModel: model }
    return {
      sha: 'c'.repeat(40),
      model,
      verdict: 'merge',
      evidence: 'checked the fast path against the unit layer',
      mode: 'review',
      at: 1_787_000_001_000,
      authoredBy: MAIN.trailerName,
      reviewerAuthorship,
      ...over,
    }
  }

  it('dates identity well-formedness from the recorder eras', () => {
    const beforeIdentity = record({ at: AUTHORSHIP_CHECK_SINCE - 1 })
    delete beforeIdentity.reviewerAuthorship
    const afterIdentity = { ...beforeIdentity, at: AUTHORSHIP_CHECK_SINCE + 1 }

    const anthropicUnverified = (at) => record({
      at,
      model: MAIN.trailerName,
      reviewerAuthorship: {
        status: 'unverified',
        claimedModel: MAIN.trailerName,
        reason: 'the recorder did not verify transcripts in this era',
      },
    })

    expect(reviewRecordWellFormed(beforeIdentity)).toBe(true)
    expect(reviewRecordWellFormed(afterIdentity)).toBe(false)
    expect(reviewRecordWellFormed(anthropicUnverified(VERIFIED_REVIEWER_SINCE - 1))).toBe(true)
    expect(reviewRecordWellFormed(anthropicUnverified(VERIFIED_REVIEWER_SINCE + 1))).toBe(false)
  })

  it('BLOCKS a changed mechanism with no record at all', () => {
    const v = evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [commit()], records: [] })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('no-review')
    const text = formatMechanismReviewVerdict(v)
    expect(text).toMatch(/FOUR-EYES GATE ON MECHANISMS/)
    expect(text).toContain('scripts/pre-push-gate-core.mjs')
    expect(text).toMatch(/mechanism-review\.mjs --record/)
  })

  it('honours only a wrapper-verified retirement at the exact contribution sha', () => {
    const pending = commit({ coveringRecordShas: ['c'.repeat(40)] })
    const retired = {
      kind: CONTRIBUTION_DISPOSITION_KIND,
      disposition: 'retired',
      sha: pending.sha,
      contributionDispositionVerified: true,
    }
    expect(
      evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [pending], records: [retired] }),
    ).toMatchObject({ block: false, clear: true, findings: [] })

    for (const changed of [
      { contributionDispositionVerified: false },
      { sha: 'd'.repeat(40) },
      { disposition: 'reviewed' },
    ]) {
      const row = { ...retired, ...changed }
      expect(
        evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [pending], records: [row] }).block,
        JSON.stringify(changed),
      ).toBe(true)
    }
  })

  it('requires every new review row to record an agreement or explicit unverified authorship claim', () => {
    const base = record({ at: AUTHORSHIP_CHECK_SINCE + 1 })
    delete base.reviewerAuthorship
    const covered = commit({ coveringRecordShas: ['c'.repeat(40)] })
    expect(evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [covered], records: [base] }).block).toBe(true)

    const unverified = {
      ...base,
      reviewerAuthorship: { status: 'unverified', claimedModel: CROSS.retired[2], reason: 'external CLI reviewer' },
    }
    expect(
      evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [covered], records: [unverified] }).block,
    ).toBe(false)

    const contradicted = {
      ...base,
      reviewerAuthorship: {
        status: 'disagreement',
        claimedModel: CROSS.retired[2],
        actualModel: MAIN.trailerName,
      },
    }
    expect(
      evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [covered], records: [contradicted] }).block,
    ).toBe(true)
  })

  it('refuses an UNVERIFIED claim from a reviewer the harness could have verified', () => {
    // Cross-vendor review of point 889 (pass 3): "unverified" used to clear for
    // every vendor, so an unknown actual reviewer could claim an independent
    // model and clear the commit without anyone having proved who read the code.
    // A main-vendor reviewer's session transcript exists at recording time, so
    // agreement is achievable and anything less no longer composes.
    const claim = (model, authorship) => ({
      ...record({ at: VERIFIED_REVIEWER_SINCE + 1, model }),
      reviewerAuthorship: { claimedModel: model, ...authorship },
    })
    // The commit under review is authored by the OTHER vendor each time, so the
    // only thing deciding these cases is the authorship claim itself.
    const judge = (rec, authorModel) =>
      evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)], authorModel })],
        records: [rec],
      }).block
    expect(judge(claim(MAIN.trailerName, { status: 'unverified', reason: 'transcript expired' }), CROSS.retired[2])).toBe(true)
    expect(
      judge(claim(MAIN.trailerName, { status: 'agreement', actualModel: MAIN.trailerName }), CROSS.retired[2]),
    ).toBe(false)
    // A cross-vendor reviewer runs outside the harness — no Claude transcript can
    // hold its messages — so a REASONED unverified claim still composes…
    expect(
      judge(claim(CROSS.retired[2], { status: 'unverified', reason: 'external CLI reviewer, no harness transcript' }), MAIN.trailerName),
    ).toBe(false)
    // …a reasonless one does not, and an unknown vendor never does.
    expect(judge(claim(CROSS.retired[2], { status: 'unverified' }), MAIN.trailerName)).toBe(true)
    expect(judge(claim('Mystery 9', { status: 'unverified', reason: 'who knows' }), MAIN.trailerName)).toBe(true)
    // Contradictory vendor markers are nobody: a label naming both families
    // reached the cross-vendor branch by first-match and cleared with only a reason.
    expect(
      judge(claim(`${MAIN.trailerName} ${VENDORS[CROSS.vendor].versionedMarkers[0].toUpperCase()}-5`, { status: 'unverified', reason: 'mixed markers' }), CROSS.retired[2]),
    ).toBe(true)
    // A cross-vendor "agreement" is fabricated evidence — no harness transcript can
    // hold that vendor's messages — and is refused even with matching names.
    expect(
      judge(claim(CROSS.retired[2], { status: 'agreement', actualModel: CROSS.retired[2] }), MAIN.trailerName),
    ).toBe(true)
    // A genuinely pre-boundary row keeps the rule under which it was recorded.
    const older = {
      ...record({ at: VERIFIED_REVIEWER_SINCE - 1, model: MAIN.trailerName }),
      reviewerAuthorship: { status: 'unverified', claimedModel: MAIN.trailerName, reason: 'transcript expired' },
    }
    expect(judge(older, CROSS.retired[2])).toBe(false)
  })

  it('preserves the reviewer-verification era without letting an old row clear newer code', () => {
    const backdated = {
      ...record({ at: VERIFIED_REVIEWER_SINCE - 1, model: MAIN.trailerName }),
      reviewerAuthorship: { status: 'unverified', claimedModel: MAIN.trailerName, reason: 'transcript expired' },
    }
    const judgeAt = (commitAt) =>
      evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)], authorModel: CROSS.retired[2], at: commitAt })],
        records: [backdated],
      }).block
    expect(judgeAt(VERIFIED_REVIEWER_SINCE + 1)).toBe(true)
    expect(judgeAt(VERIFIED_REVIEWER_SINCE - 1)).toBe(false)
  })

  it('preserves the authorship era without letting an old row clear newer code', () => {
    const bare = record({ at: AUTHORSHIP_CHECK_SINCE - 1, model: SCARCE.displayName })
    delete bare.reviewerAuthorship
    const judgeAt = (commitAt) =>
      evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)], authorModel: CROSS.retired[2], at: commitAt })],
        records: [bare],
      }).block
    expect(judgeAt(AUTHORSHIP_CHECK_SINCE + 1)).toBe(true)
    expect(judgeAt(AUTHORSHIP_CHECK_SINCE - 2)).toBe(false)
  })

  it('does not accept a blind-parallel fold as a code review', () => {
    // Dropping halfAuthors from a hand-edited row used to fall back to the
    // trailer proxy, which says nothing when the union commit does not name the
    // merger (re-review round 4). The merger here appears in no trailer, so the
    // proxy would have cleared it.
    const row = {
      ...record({ at: VERIFIED_REVIEWER_SINCE + 1, model: CROSS.retired[2], mode: 'blind-parallel' }),
      reviewerAuthorship: { status: 'unverified', claimedModel: CROSS.retired[2], reason: 'external CLI reviewer' },
      mergedBy: SCARCE.displayName,
      accounting: RECEIPT,
    }
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [row],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('no-review')
  })

  it('judges a mode wearing stray whitespace by its trimmed value on BOTH gates', () => {
    // " blind-parallel " passed well-formedness (which trims) and fell out of
    // mergeProblem (which compared raw), so one space bypassed every fold check.
    const row = {
      ...record({ at: VERIFIED_REVIEWER_SINCE + 1, model: CROSS.retired[2], mode: ' blind-parallel ' }),
      reviewerAuthorship: { status: 'unverified', claimedModel: CROSS.retired[2], reason: 'external CLI reviewer' },
    }
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [row],
    })
    expect(v.block).toBe(true)
  })

  it('keeps an unconfirmed blind fold outside code coverage', () => {
    // mergeLine used to answer every problem beyond no-merger/no-count with
    // "which wrote one of the two lists" — a false self-merge diagnosis for a
    // row whose halves the repository simply did not confirm.
    const row = {
      ...record({ at: MERGE_ACCOUNTING_SINCE + 1, model: CROSS.retired[2], mode: 'blind-parallel' }),
      mergedBy: SCARCE.displayName,
      accounting: RECEIPT,
      halfAuthors: [MAIN.trailerName, CROSS.retired[2]],
      halfAuthorsVerified: false,
    }
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [row],
    })
    expect(v.block).toBe(true)
    const text = formatMechanismReviewVerdict(v)
    expect(text).toMatch(/no review recorded/)
  })

  it('reports a zero-reviewer authorship group as UNREVIEWABLE with its reason', () => {
    const v = evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [commit()], records: [] })
    const text = formatMechanismReviewVerdict(v, {
      authorshipPlan: {
        unreviewable: [
          {
            files: ['scripts/pre-push-gate-core.mjs'],
            unreviewableReason: 'every configured reviewer vendor authored part of this contribution',
          },
        ],
      },
    })
    expect(text).toContain('UNREVIEWABLE')
    expect(text).toContain('every configured reviewer vendor authored part')
    expect(text).not.toContain('Have the OTHER model review')
  })

  it('reports mixed authorship as separately reviewable vendor groups', () => {
    const v = evaluateMechanismReview({ baseline: 'b', head: 'h'.repeat(40), pendingCommits: [commit()], records: [] })
    const text = formatMechanismReviewVerdict(v, {
      authorshipPlan: {
        groups: [
          {
            kind: 'files',
            vendor: MAIN.vendor,
            reviewer: CROSS.retired[2],
            reviewerVendor: CROSS.vendor,
            files: ['scripts/claude-guard.mjs'],
          },
          {
            kind: 'files',
            vendor: CROSS.vendor,
            reviewer: MAIN.displayName,
            reviewerVendor: MAIN.vendor,
            files: ['scripts/sol-guard.mjs'],
          },
        ],
        unreviewable: [],
      },
    })
    expect(text).toContain('MIX AUTHORSHIP')
    expect(text).toContain(`${MAIN.vendor}-authored contribution files → ${CROSS.vendor} reviewer ${CROSS.retired[2]}`)
    expect(text).toContain(`${CROSS.vendor}-authored contribution files → ${MAIN.vendor} reviewer ${MAIN.displayName}`)
    expect(text).toContain('mechanism-review-guard.mjs --status')
    expect(text).not.toContain('reviewing the branch head is enough')
  })

  it('hands a pending cross-vendor review to the successor after the context fence closes', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit()],
      records: [],
      fence: { closed: true, successor: 'the successor session' },
      sessionId: 'sealed-session',
    })
    expect(v).toMatchObject({ block: false, clear: false, deferred: true })
    expect(v.findings[0].kind).toBe('no-review')
    expect(v.reason).toContain('mechanism-review-guard')
    expect(v.reason).toContain('successor session')
    expect(v.reason).toContain('batch-boundary.mjs --clear')
  })

  it('still demands that review on the successor\'s first turn', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit()],
      records: [],
      fence: { closed: false, successor: 'the successor session' },
      sessionId: 'successor-session',
    })
    expect(v.block).toBe(true)
    expect(formatMechanismReviewVerdict(v)).toContain('mechanism-review.mjs --record')
  })

  it('PASSES once a DIFFERENT model has recorded a review', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [record()],
    })
    expect(v.block).toBe(false)
    expect(formatMechanismReviewVerdict(v)).toBe('')
  })

  describe('measured clearance bypasses', () => {
    const covered = (over = {}) => commit({ coveringRecordShas: ['c'.repeat(40)], ...over })
    const scoped = (over = {}) => record({
      pass: { index: 1, total: 1, files: ['scripts/pre-push-gate-core.mjs'], endState: 'c'.repeat(40) },
      ...over,
    })

    it('refuses same-vendor models, every co-author, and unknown authorship on the ordinary path', () => {
      const fable = record({
        model: SCARCE.displayName,
        reviewerAuthorship: { status: 'agreement', claimedModel: SCARCE.displayName, actualModel: SCARCE.displayName },
      })
      const secondAuthor = covered({ authorModels: [MAIN.trailerName, CROSS.retired[2]] })
      const unknown = covered({ authorModels: ['Unrecognised Reviewer 9'] })
      const empty = covered({ authorModels: [] })
      for (const [pending, reading] of [
        [covered(), fable],
        [secondAuthor, record()],
        [unknown, record()],
        [empty, record()],
      ]) {
        const verdict = evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [pending], records: [reading] })
        expect(verdict.block).toBe(true)
        expect(verdict.findings[0].kind).toBe('self-review')
      }
    })

    it('does not let a same-sha scoped merge retire a scoped refusal', () => {
      const refusal = scoped({ verdict: 'do-not-merge', at: 1_787_000_001_000 })
      const rerecord = scoped({ verdict: 'merge', at: 1_787_000_002_000 })
      const verdict = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [covered()],
        records: [refusal, rerecord],
      })
      expect(verdict.block).toBe(true)
      expect(verdict.findings[0].kind).toBe('do-not-merge')
    })

    it('lets a later strict-subset reading correct only an overbroad refusal scope', () => {
      const first = 'scripts/pre-push-gate-core.mjs'
      const second = 'scripts/guard-hooks.test.mjs'
      const refusal = scoped({
        verdict: 'do-not-merge',
        at: 1_787_000_001_000,
        pass: { index: 1, total: 1, files: [first, second], endState: 'c'.repeat(40) },
      })
      const narrowed = scoped({
        verdict: 'merge',
        at: 1_787_000_002_000,
        pass: { index: 1, total: 1, files: [first], endState: 'c'.repeat(40) },
      })
      const judge = (files) => evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [covered({ files })],
        records: [refusal, narrowed],
      })

      expect(judge([first]).block).toBe(false)
      const stillRefused = judge([second])
      expect(stillRefused.block).toBe(true)
      expect(stillRefused.findings[0].kind).toBe('do-not-merge')
    })

    it('keeps a file-scoped 1/3 incomplete and lets no pass-less sibling bypass it', () => {
      const first = scoped({
        pass: { index: 1, total: 3, files: ['scripts/pre-push-gate-core.mjs'], endState: 'c'.repeat(40) },
      })
      for (const rows of [[first], [first, record({ at: 1_787_000_002_000 })]]) {
        const verdict = evaluateMechanismReview({
          baseline: 'b',
          head: 'h',
          pendingCommits: [covered()],
          records: rows,
        })
        expect(verdict.block).toBe(true)
        expect(verdict.findings[0].kind).toBe('incomplete-passes')
      }
    })

    it('lets the complete 8d69529 scope settle current files from an older incomplete split', () => {
      const oldSha = 'a3a04322e3fc9fa9dfb139e10815484c5f453083'
      const reviewedSha = '8d69529674a1c7d6827e38a46769d4915226e486'
      const oldSplit = scoped({
        sha: oldSha,
        pass: {
          index: 1,
          total: 2,
          files: ['scripts/doc-budget-core.mjs', 'scripts/guard-hooks.test.mjs'],
          endState: oldSha,
        },
        at: 1_787_551_772_590,
      })
      const completeScope = scoped({
        sha: reviewedSha,
        pass: {
          index: 1,
          total: 1,
          files: ['TASKS.md', 'docs/analysis_de/retrospektive-zusammenarbeit.md', 'docs/document-cut-757.md', 'scripts/doc-budget-core.mjs'],
          endState: reviewedSha,
        },
        at: 1_787_689_347_342,
      })
      const fivePending = Array.from({ length: 5 }, (_, index) => covered({
        sha: String(index + 1).repeat(40),
        files: ['scripts/doc-budget-core.mjs'],
        coveringRecordShas: [oldSha, reviewedSha],
      }))

      const verdict = evaluateMechanismReview({
        baseline: 'b',
        head: reviewedSha,
        pendingCommits: fivePending,
        records: [oldSplit, completeScope],
      })
      expect(verdict.block).toBe(false)

      const wrongFile = {
        ...completeScope,
        pass: { ...completeScope.pass, files: ['docs/document-cut-757.md'] },
      }
      const stillOwed = evaluateMechanismReview({
        baseline: 'b',
        head: reviewedSha,
        pendingCommits: [fivePending[0]],
        records: [oldSplit, wrongFile],
      })
      expect(stillOwed.findings[0].kind).toBe('incomplete-passes')
      expect(formatMechanismReviewVerdict(stillOwed)).toContain('immutable commit boundary')
    })

    it('refuses a record timestamped before the commit it claims to read', () => {
      const verdict = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [covered({ at: 1_787_000_002_000 })],
        records: [record({ at: 1_787_000_001_000 })],
      })
      expect(verdict.block).toBe(true)
      expect(verdict.findings[0].kind).toBe('no-review')
    })

    it('keeps both spec examinations and blind-parallel folds outside code coverage', () => {
      for (const reading of [
        record({ specExamination: 'sound' }),
        record({ mode: 'blind-parallel', mergedBy: SCARCE.displayName, accounting: RECEIPT }),
      ]) {
        const verdict = evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [covered()], records: [reading] })
        expect(verdict.block).toBe(true)
        expect(verdict.findings[0].kind).toBe('no-review')
      }
    })
  })

  it('REFUSES a review by the authoring model — and says so', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [record({ model: MAIN.trailerName })],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('self-review')
    expect(formatMechanismReviewVerdict(v)).toMatch(/a same-vendor review is not independent/)
  })

  // ROUND-1 PASS-1 FINDING (18.08.2026): `wellFormed` asked only for a verdict
  // and a model, so a hand-edited row with no usable evidence — or none of the
  // mode the recorder has demanded since point 541 — entered `sound` and
  // cleared the gate on the recorder's say-so alone.
  it('REFUSES a hand-edited row whose evidence the recorder would refuse', () => {
    const covered = commit({ coveringRecordShas: ['c'.repeat(40)] })
    for (const evidence of [
      '',
      'looks ok',
      '<what the review actually checked>',
      'Checked nothing; the material was not supplied',
      'the diff could not be read by this run',
    ]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [covered],
        records: [record({ evidence })],
      })
      expect(v.block, `evidence: "${evidence}"`).toBe(true)
      expect(v.findings[0].kind).toBe('no-review')
    }
  })

  it('REFUSES a row with no mode regardless of its timestamps', () => {
    // Presence, not value: an unknown mode may be a newer CLI's legitimate one
    // (pinned below under "the mode is required to WRITE a record") — but a
    // mode-era row with NONE, or with no timestamp to date it, is hand-made.
    const covered = commit({ coveringRecordShas: ['c'.repeat(40)] })
    for (const over of [{ mode: '' }, { mode: '', at: undefined }]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [covered],
        records: [record(over)],
      })
      expect(v.block, JSON.stringify(over)).toBe(true)
    }
    // Neither the row nor commit clock selects a weaker parser.
    const legacy = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)], at: MODE_REQUIRED_SINCE - 9000 })],
      records: [record({ mode: '', at: MODE_REQUIRED_SINCE - 5000 })],
    })
    expect(legacy.block).toBe(true)
    // …and the SAME old row does not clear a commit made after the rule: a
    // record predating the commit it clears reviewed something else.
    const modernCommit = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [covered],
      records: [record({ mode: '', at: MODE_REQUIRED_SINCE - 5000 })],
    })
    expect(modernCommit.block).toBe(true)
  })

  it('keeps a hand-edited blind union outside code-review coverage', () => {
    // The ledger is a tracked text file; the recorder's refusal of a self-merge
    // has to hold at the gate too, or an edited row walks straight past it
    // (four-eyes finding on point 634).
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [record({ mode: 'blind-parallel', mergedBy: MAIN.displayName, accounting: RECEIPT })],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('no-review')
  })

  it('does not turn even a valid third-model fold into a code review', () => {
    const pending = [commit({ coveringRecordShas: ['c'.repeat(40)] })]
    const third = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: pending,
      records: [record({ mode: 'blind-parallel', mergedBy: CROSS.retired[2], accounting: RECEIPT })],
    })
    expect(third.block).toBe(true)
    const fallback = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: pending,
      records: [
        record({
          mode: 'blind-parallel',
          mergedBy: MAIN.displayName,
          accounting: RECEIPT,
          mergeFallback: 'Sol was unreachable',
        }),
      ],
    })
    expect(fallback.block).toBe(true)
  })

  it('never treats a blind-parallel row as a code reading, whatever its date', () => {
    const pending = [commit({ coveringRecordShas: ['c'.repeat(40)] })]
    // A row from before MERGE_ACCOUNTING_SINCE carries neither field and stands —
    // for a commit of its own era; the cutoffs read the later of row and commit
    // time, so the legacy fixture's commit predates the rule too.
    const legacy = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)], at: MERGE_ACCOUNTING_SINCE - 2 })],
      records: [record({ mode: 'blind-parallel', at: MERGE_ACCOUNTING_SINCE - 1 })],
    })
    expect(legacy.block).toBe(true)
    // A row written since owes both — leaving the fields out is not a legacy row.
    for (const over of [
      {},
      { mergedBy: CROSS.retired[2] },
      { mergedBy: CROSS.retired[2], accounting: 'I counted them all' },
    ]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: pending,
        records: [record({ mode: 'blind-parallel', at: MERGE_ACCOUNTING_SINCE + 1, ...over })],
      })
      expect(v.block, JSON.stringify(over)).toBe(true)
      expect(v.findings[0].kind).toBe('no-review')
    }
    expect(
      formatMechanismReviewVerdict(
        evaluateMechanismReview({
          baseline: 'b',
          head: 'h',
          pendingCommits: pending,
          records: [record({ mode: 'blind-parallel', at: MERGE_ACCOUNTING_SINCE + 1, mergedBy: CROSS.retired[2] })],
        }),
      ),
    ).toMatch(/no review recorded/)
  })

  it('does NOT read a row with no timestamp as a legacy one', () => {
    // Omitting `at` together with the merger and the count was a way past every
    // check (four-eyes review, third round): unstamped is not old.
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [{ sha: 'c'.repeat(40), model: SCARCE.displayName, verdict: 'merge', mode: 'blind-parallel' }],
    })
    expect(v.block).toBe(true)
  })

  it('judges the two-model FALLBACK instead of accepting any word in the field', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [record({ mode: 'blind-parallel', mergedBy: MAIN.displayName, accounting: RECEIPT, mergeFallback: 'x' })],
    })
    expect(v.block).toBe(true)
  })

  it('reads both wordings of the merged count, and checks the unit the new one names', () => {
    // The parenthesis has always counted INPUT ENTRIES folded, never union rows,
    // but the old line said only "N merged" beside a union count it does not add
    // up to — cross-vendor review of point 834 read 61 union entries "(18 merged,
    // 5 only A, 47 only B)" as 70 and called it a mixed unit, twice. The printer
    // names the unit now. Rows recorded before that keep clearing the gate: a
    // receipt is evidence of what the accounting printed and is not rewritten.
    const old = '14 A + 56 B entries → 61 union entries (18 merged, 5 only A, 47 only B): every input entry accounted for'
    const named = '14 A + 56 B entries → 61 union entries (18 of the 70 input entries merged, 5 only A, 47 only B): every input entry accounted for'
    expect(receiptBalances(old)).toBe(true)
    expect(receiptBalances(named)).toBe(true)
    // The named total is CHECKED, not merely parsed — otherwise naming the unit
    // would add a number nothing stands behind.
    const wrong = '14 A + 56 B entries → 61 union entries (18 of the 99 input entries merged, 5 only A, 47 only B): every input entry accounted for'
    expect(receiptBalances(wrong)).toBe(false)
  })

  it('counts in BigInt, so IEEE-754 rounding cannot balance forged arithmetic', () => {
    // Individually safe operands still produce unsafe SUMS near 2^53: both
    // unequal totals of the first line round to the same double, and each later
    // slot has its own way to hide one entry the same way (re-review round 8).
    const MAX = '9007199254740991' // 2^53 - 1
    const forged = [
      `${MAX} A + 2 B entries → ${MAX} union entries (2 merged, 9007199254740989 only A, 1 only B): every input entry accounted for`,
      `2 A + ${MAX} B entries → ${MAX} union entries (2 merged, 1 only A, 9007199254740989 only B): every input entry accounted for`,
      `${MAX} A + 2 B entries → ${MAX} union entries (2 of the 9007199254740992 input entries merged, 9007199254740990 only A, 1 only B): every input entry accounted for`,
    ]
    for (const line of forged) expect(receiptBalances(line), line).toBe(false)
    // A HONEST line in the same range still balances — the defence is exact
    // arithmetic, not a size cap.
    const honest = `${MAX} A + 2 B entries → 9007199254740992 union entries (2 merged, 9007199254740990 only A, 1 only B): every input entry accounted for`
    expect(receiptBalances(honest)).toBe(true)
  })

  it('refuses a receipt whose numbers do not add up', () => {
    const cooked = '3 A + 2 B entries → 4 union entries (1 merged, 1 only A, 1 only B): every input entry accounted for'
    expect(receiptBalances(cooked)).toBe(false)
    expect(receiptBalances(RECEIPT)).toBe(true)
    // and the arithmetic edges the shape alone would wave through
    expect(receiptBalances('1 A + 1 B entries → 2 union entries (0 merged, 2 only A, 0 only B): every input entry accounted for')).toBe(false)
    expect(receiptBalances('0 A + 0 B entries → 3 union entries (0 merged, 0 only A, 0 only B): every input entry accounted for')).toBe(false)
    // The union's SIZE follows from the dispositions: two entries that were not
    // merged cannot share one union entry, and folds cannot outnumber the pairs.
    expect(receiptBalances('1 A + 1 B entries → 1 union entries (0 merged, 1 only A, 1 only B): every input entry accounted for')).toBe(false)
    expect(receiptBalances('2 A + 2 B entries → 4 union entries (4 merged, 0 only A, 0 only B): every input entry accounted for')).toBe(false)
    expect(receiptBalances('2 A + 2 B entries → 2 union entries (4 merged, 0 only A, 0 only B): every input entry accounted for')).toBe(true)
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [record({ mode: 'blind-parallel', mergedBy: CROSS.retired[2], accounting: cooked })],
    })
    expect(v.block).toBe(true)
  })

  it('does not let a blind merge by a second co-author cover code', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [
        commit({ coveringRecordShas: ['c'.repeat(40)], authorModels: [MAIN.trailerName, SCARCE.trailerName] }),
      ],
      records: [record({ mode: 'blind-parallel', mergedBy: SCARCE.displayName, accounting: RECEIPT })],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('no-review')
  })

  it('BLOCKS on a do-not-merge verdict as loudly as on a missing record', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [record({ verdict: BLOCKING_VERDICT, evidence: 'the fast path skips the tested files' })],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('do-not-merge')
    expect(formatMechanismReviewVerdict(v)).toMatch(/DO-NOT-MERGE/)
    expect(formatMechanismReviewVerdict(v)).toMatch(/the fast path skips the tested files/)
  })

  it('charges a file-scoped refusal to the contribution it read, not an ancestor that only co-touched the file', () => {
    const readSha = 'd'.repeat(40)
    const coTouchedSha = 'c'.repeat(40)
    const file = 'scripts/pre-push-gate-core.mjs'
    const refusal = record({
      sha: readSha,
      verdict: BLOCKING_VERDICT,
      evidence: 'the end-state fast path skips the required check',
      containedShas: new Set([coTouchedSha, readSha]),
      pass: { index: 1, total: 1, files: [file], endState: readSha },
    })
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: readSha,
      pendingCommits: [
        commit({ sha: coTouchedSha, coveringRecordShas: [readSha] }),
        commit({ sha: readSha, coveringRecordShas: [readSha] }),
      ],
      records: [refusal],
    })

    expect(v.findings.map((finding) => [finding.commit.sha, finding.kind])).toEqual([
      [readSha, 'do-not-merge'],
    ])
    expect(v.reviewScopes).toEqual([{
      recordSha: readSha,
      readContributionSha: readSha,
      coTouchingContributionShas: [coTouchedSha],
      files: [file],
    }])
    expect(formatMechanismReviewVerdict(v)).toContain(`READ ${readSha.slice(0, 7)}`)
    expect(formatMechanismReviewVerdict(v)).toContain(`CO-TOUCHED ${coTouchedSha.slice(0, 7)}`)
  })

  it('mutation-checks the refusal boundary and keeps an unscoped refusal at full range strength', () => {
    const readSha = 'd'.repeat(40)
    const coTouchedSha = 'c'.repeat(40)
    const scoped = record({
      sha: readSha,
      verdict: BLOCKING_VERDICT,
      evidence: 'the end-state fast path skips the required check',
      containedShas: new Set([coTouchedSha, readSha]),
      pass: {
        index: 1,
        total: 1,
        files: ['scripts/pre-push-gate-core.mjs'],
        endState: readSha,
      },
    })
    const pendingCommits = [
      commit({ sha: coTouchedSha, coveringRecordShas: [readSha] }),
      commit({ sha: readSha, coveringRecordShas: [readSha] }),
    ]
    const count = (row) => evaluateMechanismReview({
      baseline: 'b',
      head: readSha,
      pendingCommits,
      records: [row],
    }).findings.length

    expect(count(scoped)).toBe(1)
    expect(count({ ...scoped, pass: { ...scoped.pass, endState: coTouchedSha } })).toBe(2)
    const { pass: _removedBoundary, ...unscoped } = scoped
    expect(count(unscoped)).toBe(2)
  })

  it('lets a later review supersede an earlier refusal ONLY by descent (second landing round)', () => {
    // The clearing record descends from the refused one — the guard measured
    // it (containedShas is attachCoverage's rev-list of the record's sha).
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40), 'd'.repeat(40)] })],
      records: [
        record({ verdict: 'do-not-merge', at: 1_787_000_001_000 }),
        record({
          sha: 'd'.repeat(40),
          verdict: 'merge-with-fixes',
          at: 1_787_000_005_000,
          containedShas: new Set(['d'.repeat(40), 'c'.repeat(40)]),
        }),
      ],
    })
    expect(v.block).toBe(false)
  })

  it('clears a refusal through fixes authored by its reviewer and cleared by the other vendor', () => {
    const refusedSha = 'c'.repeat(40)
    const answerSha = 'd'.repeat(40)
    const files = ['docs/guide.md', 'scripts/guide-brevity-core.mjs']
    const refused = commit({
      sha: refusedSha,
      authorModel: MAIN.trailerName,
      authorModels: [MAIN.trailerName],
      files,
      coveringRecordShas: [refusedSha, answerSha],
    })
    const answer = commit({
      sha: answerSha,
      at: 1_787_000_004_000,
      authorModel: CROSS.retired[2],
      authorModels: [CROSS.retired[2]],
      files,
      coveringRecordShas: [answerSha],
    })
    const refusal = record({
      sha: refusedSha,
      verdict: 'do-not-merge',
      at: 1_787_000_001_000,
      containedShas: new Set([refusedSha]),
      pass: { index: 1, total: 1, files, endState: refusedSha },
    })
    const answerClearance = record({
      sha: answerSha,
      model: MAIN.trailerName,
      authoredBy: CROSS.retired[2],
      verdict: 'merge',
      at: 1_787_000_005_000,
      containedShas: new Set([answerSha, refusedSha]),
    })

    const verdict = evaluateMechanismReview({
      baseline: 'b',
      head: answerSha,
      pendingCommits: [refused, answer],
      records: [refusal, answerClearance],
    })

    expect(verdict.block).toBe(false)

    const siblingReview = evaluateMechanismReview({
      baseline: 'b',
      head: answerSha,
      pendingCommits: [refused, answer],
      records: [refusal, { ...answerClearance, containedShas: new Set([answerSha]) }],
    })
    expect(siblingReview.findings.find((finding) => finding.commit.sha === refusedSha)?.kind).toBe('do-not-merge')

    const partialAnswer = evaluateMechanismReview({
      baseline: 'b',
      head: answerSha,
      pendingCommits: [refused, { ...answer, files: [files[0]] }],
      records: [refusal, answerClearance],
    })
    expect(partialAnswer.findings.find((finding) => finding.commit.sha === refusedSha)?.commit.files).toEqual([
      files[1],
    ])

    const splitClaim = {
      ...answerClearance,
      at: answerClearance.at + 1,
      pass: { index: 1, total: 2, files: [files[0]], endState: answerSha },
    }
    const incompleteAnswer = evaluateMechanismReview({
      baseline: 'b',
      head: answerSha,
      pendingCommits: [refused, answer],
      records: [refusal, answerClearance, splitClaim],
    })
    expect(incompleteAnswer.findings.find((finding) => finding.commit.sha === refusedSha)?.kind).toBe(
      'do-not-merge',
    )
  })

  it('keeps the refusal open when the cross-vendor clearance has no measured answering commit', () => {
    const refusedSha = 'c'.repeat(40)
    const answerSha = 'd'.repeat(40)
    const files = ['docs/guide.md', 'scripts/guide-brevity-core.mjs']
    const refused = commit({
      sha: refusedSha,
      authorModel: MAIN.trailerName,
      authorModels: [MAIN.trailerName],
      files,
      coveringRecordShas: [refusedSha, answerSha],
    })
    const refusal = record({
      sha: refusedSha,
      verdict: 'do-not-merge',
      at: 1_787_000_001_000,
      containedShas: new Set([refusedSha]),
      pass: { index: 1, total: 1, files, endState: refusedSha },
    })
    const ungroundedClearance = record({
      sha: answerSha,
      model: MAIN.trailerName,
      authoredBy: CROSS.retired[2],
      verdict: 'merge',
      at: 1_787_000_005_000,
      containedShas: new Set([answerSha, refusedSha]),
    })

    const verdict = evaluateMechanismReview({
      baseline: 'b',
      head: answerSha,
      pendingCommits: [refused],
      records: [refusal, ungroundedClearance],
    })

    expect(verdict.block).toBe(true)
    expect(verdict.findings[0].kind).toBe('do-not-merge')
  })

  it('does not turn same-vendor authorship and review into a refusal answer', () => {
    const refusedSha = 'c'.repeat(40)
    const answerSha = 'd'.repeat(40)
    const file = 'scripts/guide-brevity-core.mjs'
    const refused = commit({
      sha: refusedSha,
      authorModel: MAIN.trailerName,
      authorModels: [MAIN.trailerName],
      files: [file],
      coveringRecordShas: [refusedSha, answerSha],
    })
    const sameVendorAnswer = commit({
      sha: answerSha,
      at: 1_787_000_004_000,
      authorModel: SCARCE.trailerName,
      authorModels: [SCARCE.trailerName],
      files: [file],
      coveringRecordShas: [answerSha],
    })
    const refusal = record({
      sha: refusedSha,
      verdict: 'do-not-merge',
      at: 1_787_000_001_000,
      containedShas: new Set([refusedSha]),
      pass: { index: 1, total: 1, files: [file], endState: refusedSha },
    })
    const selfReview = record({
      sha: answerSha,
      model: MAIN.trailerName,
      authoredBy: SCARCE.trailerName,
      verdict: 'merge',
      at: 1_787_000_005_000,
      containedShas: new Set([answerSha, refusedSha]),
    })

    const verdict = evaluateMechanismReview({
      baseline: 'b',
      head: answerSha,
      pendingCommits: [refused, sameVendorAnswer],
      records: [refusal, selfReview],
    })

    expect(verdict.block).toBe(true)
    expect(verdict.findings.find((finding) => finding.commit.sha === refusedSha)?.kind).toBe('do-not-merge')
  })

  it('never lets a spec examination answer a do-not-merge, even at a descendant sha', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40), 'd'.repeat(40)] })],
      records: [
        record({ verdict: 'do-not-merge', at: 1_787_000_001_000 }),
        record({
          sha: 'd'.repeat(40),
          verdict: 'merge',
          at: 1_787_000_005_000,
          containedShas: new Set(['d'.repeat(40), 'c'.repeat(40)]),
          specExamination: 'sound',
        }),
      ],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('do-not-merge')
  })

  it('does not accept a spec examination as the missing code review', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [record({ verdict: 'merge', specExamination: 'sound' })],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('no-review')
  })

  it('a later clearing that does NOT descend from the refusal answers nothing (second landing round)', () => {
    // Timestamp-only supersession let a merge review of an ancestor — or of
    // an unrelated sibling — clear a do-not-merge on newer work: a verdict on
    // work that does not contain the fix. Three shapes, all demanding more:
    // a measured non-descent, a missing ancestry fact, and the same sha.
    for (const clearing of [
      { sha: 'd'.repeat(40), containedShas: new Set(['d'.repeat(40)]) },
      { sha: 'd'.repeat(40) },
      { sha: 'c'.repeat(40), containedShas: new Set(['c'.repeat(40)]) },
    ]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40), 'd'.repeat(40)] })],
        records: [
          record({ verdict: 'do-not-merge', at: 1_787_000_001_000 }),
          record({ verdict: 'merge', at: 1_787_000_005_000, ...clearing }),
        ],
      })
      expect(v.block, JSON.stringify(clearing.sha)).toBe(true)
      expect(v.findings[0].kind).toBe('do-not-merge')
      expect(formatMechanismReviewVerdict(v)).toContain('DESCENDS')
    }
  })

  it('ignores a half-written ledger line instead of clearing on it', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [record({ verdict: '' })],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('no-review')
  })

  // THE GATE REVALIDATES THE EVIDENCE, NOT ONLY THE RECORDER (sixth cross-vendor
  // round, pass 1): the ledger is a tracked file anyone can hand-edit, so a
  // pass-less `merge` row with no evidence — or with an admission that no
  // material was delivered — entered `sound` and cleared the range.
  it('does not clear on a hand-added row that carries NO evidence at all', () => {
    for (const evidence of ['', '   ', undefined]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
        records: [record({ evidence })],
      })
      expect(v.block, JSON.stringify(evidence)).toBe(true)
      expect(v.findings[0].kind).toBe('no-review')
    }
  })

  it('does not clear on evidence ADMITTING that no material was delivered', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [record({ evidence: 'no material was supplied; the diff could not be read' })],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('no-review')
  })

  it('leaves a turn that changed no mechanism completely alone', () => {
    const v = evaluateMechanismReview({ baseline: 'b', head: 'h', pendingCommits: [], records: [] })
    expect(v).toMatchObject({ block: false, clear: true, bootstrap: false })
  })

  it('refuses a missing baseline instead of grandfathering at HEAD', () => {
    const v = evaluateMechanismReview({ baseline: null, head: 'h', pendingCommits: [commit()], records: [] })
    expect(v).toMatchObject({ block: true, clear: false, bootstrap: false })
    expect(v.findings[0].kind).toBe('missing-baseline')
    expect(formatMechanismReviewVerdict(v)).toMatch(/baseline is missing/)
  })

  it('refuses the same missing-baseline bootstrap on main with an empty pending set', () => {
    const head = 'a'.repeat(40)
    const v = evaluateMechanismReview({ baseline: null, baselineMissing: true, head, pendingCommits: [], records: [] })
    expect(v.block).toBe(true)
    expect(v.clear).toBe(false)
    expect(v.head).toBe(head)
  })

  it('reports EVERY offending commit, not just the first', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [
        commit({ sha: '1'.repeat(40), subject: 'first' }),
        commit({ sha: '2'.repeat(40), subject: 'second', files: ['scripts/git-hooks/pre-push'] }),
      ],
      records: [],
    })
    expect(v.findings).toHaveLength(2)
    const text = formatMechanismReviewVerdict(v)
    expect(text).toContain('1111111')
    expect(text).toContain('2222222')
    expect(text).toContain('scripts/git-hooks/pre-push')
  })

  it('does not let a record for an UNRELATED commit clear the gate', () => {
    // coveringRecordShas is what ancestry resolved; a record outside it must not
    // be picked up by sha similarity or by being the only one in the ledger.
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: [] })],
      records: [record({ sha: 'f'.repeat(40) })],
    })
    expect(v.block).toBe(true)
  })

  // POINT 714: a range whose material no single round can hold is reviewed in
  // passes over the FILE SET, and one pass clears nothing on its own.
  describe('a review split into passes', () => {
    // The commit's OWN mechanism file travels in pass 1: a composition covers
    // what its passes NAME, so a split whose files never mention the changed
    // guard covers nothing about it (cross-vendor review, first round).
    const MECH = 'scripts/pre-push-gate-core.mjs'
    const pass = (index, total, over = {}) =>
      record({
        pass: { index, total, files: index === 1 ? [MECH, 'scripts/f1.mjs'] : [`scripts/f${index}.mjs`] },
        at: MERGE_ACCOUNTING_SINCE + 1000 + index,
        // The wrapper's fresh range measurement (round-2 pass 1): a composition
        // without one clears nothing, so every fixture carries the range its
        // own split covers.
        rangeFiles: [MECH, ...Array.from({ length: total }, (_, i) => `scripts/f${i + 1}.mjs`)],
        ...over,
      })
    const covered = { coveringRecordShas: ['c'.repeat(40)] }

    it('BLOCKS while a pass is still missing, and names which', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 3), pass(3, 3)],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('incomplete-passes')
      const text = formatMechanismReviewVerdict(v)
      expect(text).toContain('split into 3 passes')
      expect(text).toContain('missing pass 2')
      expect(text).not.toContain('cross-review.mjs --sha')
      expect(text).toContain('immutable commit boundary')
    })

    it('replays the measured 408757d mixed-vendor split through the planner assignment', () => {
      const sha = '408757db2bc0b6bc8a7f57dc0d2b6ea5981c3ece'
      const shape = [
        [CROSS.retired[2], ['.claude/queue-rank.json', 'docs/analysis_de/vibe-coding-anleitung.md', 'docs/command-index.md', 'docs/document-cut-757.md']],
        [CROSS.retired[2], ['docs/work-packages.md', 'scripts/author-routing-core.mjs']],
        [CROSS.retired[2], ['scripts/author-routing-core.test.mjs', 'scripts/guide-brevity-core.mjs', 'scripts/guide-brevity-core.test.mjs']],
        [CROSS.retired[2], ['scripts/render-verify-charges.mjs', 'scripts/verify/report-archive-names.mjs', 'scripts/verify/report.mjs']],
        [SCARCE.displayName, ['.claude/mechanism-reviews.jsonl', 'scripts/mechanism-review-guard.mjs']],
        [SCARCE.displayName, ['scripts/mechanism-review-guard.test.mjs', 'scripts/render-verify-core.mjs']],
        [SCARCE.displayName, ['scripts/render-verify-core.test.mjs', 'scripts/section-tag-core.mjs', 'scripts/verify/sections.mjs']],
        [MAIN.displayName, ['scripts/criticality-review-guard.mjs', 'scripts/mechanism-review-core.test.mjs']],
        [MAIN.displayName, ['scripts/render-verify-guard.mjs', 'scripts/render-verify-guard.test.mjs', 'scripts/render-verify-recorder.mjs']],
        [MAIN.displayName, ['scripts/cross-review.mjs', 'scripts/tasks-spec-guard.mjs', 'scripts/verify/sections.test.mjs', 'scripts/cross-review-plan.test.mjs']],
        [SCARCE.displayName, ['scripts/mechanism-review-core.mjs']],
        [SCARCE.displayName, ['scripts/render-verify-recorder.test.mjs']],
        [SCARCE.displayName, ['scripts/verify/README.md']],
      ]
      const rows = shape.map(([model, files], offset) => record({
        sha,
        model,
        verdict: 'merge',
        at: MERGE_ACCOUNTING_SINCE + 10_000 + offset,
        pass: { index: offset + 1, total: 13, files, endState: sha },
      }))
      const plan = {
        fits: false,
        passes: shape.map(([reviewer, files], offset) => ({
          index: offset + 1,
          total: 13,
          reviewer,
          files,
        })),
      }
      const verified = verifiedPlannerPasses(rows, new Map([[sha, plan]]))
      expect(verified.size).toBe(13)

      const input = {
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({
          authorModel: MAIN.trailerName,
          files: ['scripts/mechanism-review-core.mjs'],
          coveringRecordShas: [sha],
        })],
        records: rows,
        plannerVerifiedPasses: verified,
      }
      expect(evaluateMechanismReview(input).block).toBe(false)

      // Mutation checks both halves of the contract: an absent round and a row
      // whose reviewer no longer matches the planner each restore the exact
      // incomplete-passes refusal instead of inheriting the prior stamp.
      const withoutSeven = rows.filter((row) => row.pass.index !== 7)
      const missing = evaluateMechanismReview({
        ...input,
        records: withoutSeven,
        plannerVerifiedPasses: verifiedPlannerPasses(withoutSeven, new Map([[sha, plan]])),
      })
      expect(missing.findings[0].kind).toBe('incomplete-passes')
      expect(missing.findings[0].passes.missing).toContain(7)

      const changed = rows.map((row) => row.pass.index === 11 ? { ...row, model: MAIN.displayName } : row)
      const mismatched = evaluateMechanismReview({
        ...input,
        records: changed,
        plannerVerifiedPasses: verifiedPlannerPasses(changed, new Map([[sha, plan]])),
      })
      expect(mismatched.findings[0].kind).toBe('incomplete-passes')
      expect(mismatched.findings[0].passes.missing).toContain(11)
    })

    it('CLEARS once every pass of the split is on record', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 3), pass(2, 3), pass(3, 3)],
      })
      expect(v.block).toBe(false)
    })

    // ESCALATION ROUND, PASSES 1/2: the gate keeps only mechanism paths per
    // commit, so a composition judged against them alone read complete while
    // ordinary files of the reviewed range were in no pass — a range-wide
    // clearance over files nobody read. Where the wrapper measured the
    // record's range (rangeFiles), its WHOLE file set is what the union must
    // cover.
    it('BLOCKS a complete-looking split whose union misses a file of the reviewed range', () => {
      const rangeFiles = [MECH, 'scripts/f2.mjs', 'scripts/f3.mjs', 'docs/ordinary.md']
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 3, { rangeFiles }), pass(2, 3, { rangeFiles }), pass(3, 3, { rangeFiles })],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('incomplete-passes')
      expect(v.findings[0].passes.uncovered).toEqual(['docs/ordinary.md'])
      expect(formatMechanismReviewVerdict(v)).toContain('docs/ordinary.md')
    })

    it('CLEARS the same split once its union covers the whole measured range', () => {
      const rangeFiles = [MECH, 'scripts/f1.mjs', 'scripts/f2.mjs', 'scripts/f3.mjs']
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 3, { rangeFiles }), pass(2, 3, { rangeFiles }), pass(3, 3, { rangeFiles })],
      })
      expect(v.block).toBe(false)
    })

    it('BLOCKS a complete-looking split whose range was never measured (round-2 pass 1)', () => {
      // The old fallback judged such passes against the commit's own mechanism
      // paths alone — a narrower demand, silently, exactly when nothing could
      // say which files the range really changed.
      const unmeasured = (index, total) =>
        record({
          pass: { index, total, files: index === 1 ? [MECH, 'scripts/f1.mjs'] : [`scripts/f${index}.mjs`] },
          at: MERGE_ACCOUNTING_SINCE + 1000 + index,
        })
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [unmeasured(1, 2), unmeasured(2, 2)],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('incomplete-passes')
      expect(v.findings[0].passes.coverageUnknown).toBe(true)
    })

    it('takes the WORST verdict of the composition — one refusing pass refuses the range', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 2), pass(2, 2, { verdict: 'do-not-merge' })],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('do-not-merge')
    })

    // A PASS-LESS RECORD DOES NOT STAND IN FOR A RECORDED SPLIT (escalation
    // round of the cross-vendor review). The passes at a sha ARE the recorded
    // measurement that its range did not fit one review round, and the offering
    // tool never prints a whole-range record for such a range — so a pass-less
    // row at the same sha can only arrive by hand, and clearing on it would
    // cover the files the missing passes never read. The recorder cannot make
    // this check (it does not know the range); the gate, which does, makes it.
    it('BLOCKS a pass-less record at a sha whose recorded split is incomplete', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 3), record({ at: MERGE_ACCOUNTING_SINCE + 9000 })],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('incomplete-passes')
      const text = formatMechanismReviewVerdict(v)
      expect(text).toContain('does NOT stand in')
      expect(text).toContain('missing pass 2')
    })

    it('still clears a pass-less record at a sha with NO recorded split', () => {
      // That is the ordinary whole-range review a reviewer reading the
      // repository itself produces, and every row predating point 714.
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [record({ at: MERGE_ACCOUNTING_SINCE + 9000 })],
      })
      expect(v.block).toBe(false)
    })

    it('clears a COMPLETE split whatever pass-less rows stand beside it', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 2), pass(2, 2), record({ at: MERGE_ACCOUNTING_SINCE + 9000 })],
      })
      expect(v.block).toBe(false)
    })

    it('BLOCKS a pass-less record at ANOTHER covering sha while a split stands incomplete', () => {
      // The split at sha c measured a range CONTAINING this commit as too large
      // for one round. A descendant head's material can genuinely be smaller —
      // a later commit may delete what overflowed — but this gate reads the
      // ledger and cannot measure that, so clearing on the descendant's
      // pass-less row would cover the files c's missing passes never read
      // (fifth cross-vendor round). Erring wide only ever refuses, and the way
      // out is completing the recorded passes.
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40), 'd'.repeat(40)] })],
        records: [pass(1, 3), record({ sha: 'd'.repeat(40), at: MERGE_ACCOUNTING_SINCE + 9000 })],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('incomplete-passes')
    })

    it('keeps a pass-less review when a descendant file-scoped split is disjoint from the remaining debt', () => {
      const descendant = 'd'.repeat(40)
      const scopedPass = (index) => record({
        sha: descendant,
        pass: {
          index,
          total: 2,
          files: [`docs/review-scope-${index}.md`],
          endState: descendant,
        },
        at: MERGE_ACCOUNTING_SINCE + 2000 + index,
      })
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40), descendant] })],
        records: [record({ at: MERGE_ACCOUNTING_SINCE + 1000 }), scopedPass(1), scopedPass(2)],
      })
      expect(v.block).toBe(false)
    })

    it('does not let a descendant file-scoped split poison an ancestor that only co-touched its file', () => {
      const descendant = 'd'.repeat(40)
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40), descendant] })],
        records: [
          record({ at: MERGE_ACCOUNTING_SINCE + 1000 }),
          record({
            sha: descendant,
            model: MAIN.trailerName,
            containedShas: new Set(['c'.repeat(40), descendant]),
            pass: { index: 1, total: 2, files: [MECH], endState: descendant },
            at: MERGE_ACCOUNTING_SINCE + 2000,
          }),
        ],
      })
      expect(v.block).toBe(false)
    })

    it.each([
      ['missing', undefined],
      ['a string', MECH],
    ])('still poisons a pass-less review when a descendant file claim has %s pass.files', (_shape, files) => {
      const descendant = 'd'.repeat(40)
      const malformedPass = { index: 1, total: 2, endState: descendant }
      if (files !== undefined) malformedPass.files = files
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40), descendant] })],
        records: [
          record({ at: MERGE_ACCOUNTING_SINCE + 1000 }),
          record({
            sha: descendant,
            pass: malformedPass,
            at: MERGE_ACCOUNTING_SINCE + 2000,
          }),
        ],
      })
      expect(v.block).toBe(true)
    })

    it('still clears a COMPLETE split beside a pass-less record at another covering sha', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40), 'd'.repeat(40)] })],
        records: [pass(1, 2), pass(2, 2), record({ sha: 'd'.repeat(40), at: MERGE_ACCOUNTING_SINCE + 9000 })],
      })
      expect(v.block).toBe(false)
    })

    // MALFORMED PASS METADATA IS STILL SPLIT EVIDENCE (fifth cross-vendor
    // round). The recorder refuses to write an index outside its total or a
    // row without files, so such a row can only arrive by hand — and it still
    // witnesses that somebody measured this range as split, so it poisons the
    // pass-less shortcut rather than being ignored. It composes NOTHING: its
    // index never fills a slot 1..total, so the composition stays incomplete.
    it('lets a malformed pass row refuse the pass-less shortcut without composing anything', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [
          record({ pass: { index: 99, total: 2, files: [MECH] }, at: MERGE_ACCOUNTING_SINCE + 1500 }),
          record({ at: MERGE_ACCOUNTING_SINCE + 9000 }),
        ],
      })
      expect(v.block).toBe(true)
    })

    it('an older COMPLETE composition cannot mask a newer INCOMPLETE split (final round)', () => {
      // The suppression path: the newer split at another covering sha — its
      // recorded pass even saying do-not-merge — was silently outranked by an
      // older complete set whose worst verdict was merge.
      const oldSha = 'c'.repeat(40)
      const newSha = 'd'.repeat(40)
      const oldPass = (index) =>
        record({
          sha: oldSha,
          pass: { index, total: 2, files: index === 1 ? [MECH, 'scripts/f1.mjs'] : ['scripts/f2.mjs'] },
          at: MERGE_ACCOUNTING_SINCE + 1000 + index,
          rangeFiles: [MECH, 'scripts/f1.mjs', 'scripts/f2.mjs'],
        })
      const newIncomplete = record({
        sha: newSha,
        verdict: 'do-not-merge',
        pass: { index: 1, total: 3, files: [MECH] },
        at: MERGE_ACCOUNTING_SINCE + 9000,
        rangeFiles: [MECH, 'scripts/f1.mjs', 'scripts/f2.mjs'],
      })
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: [oldSha, newSha] })],
        records: [oldPass(1), oldPass(2), newIncomplete],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('incomplete-passes')
    })

    it('a LATER complete review still supersedes an EARLIER incomplete split', () => {
      const oldSha = 'c'.repeat(40)
      const newSha = 'd'.repeat(40)
      const earlierIncomplete = record({
        sha: oldSha,
        pass: { index: 1, total: 3, files: [MECH] },
        at: MERGE_ACCOUNTING_SINCE + 1000,
        rangeFiles: [MECH],
      })
      const laterComplete = (index) =>
        record({
          sha: newSha,
          pass: { index, total: 2, files: index === 1 ? [MECH, 'scripts/f1.mjs'] : ['scripts/f2.mjs'] },
          at: MERGE_ACCOUNTING_SINCE + 9000 + index,
          rangeFiles: [MECH, 'scripts/f1.mjs', 'scripts/f2.mjs'],
          // The superseding review DESCENDS from the split it masks (fourth
          // landing round): the guard's measured ancestry fact travels on the
          // record, and a later clock alone supersedes nothing.
          containedShas: new Set([newSha, oldSha]),
        })
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: [oldSha, newSha] })],
        records: [earlierIncomplete, laterComplete(1), laterComplete(2)],
      })
      expect(v.block).toBe(false)
      // …while the SAME later complete review at an unrelated sibling — no
      // ancestry fact containing the split's sha — masks nothing.
      const sibling = (index) => ({ ...laterComplete(index), containedShas: new Set([newSha]) })
      const masked = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: [oldSha, newSha] })],
        records: [earlierIncomplete, sibling(1), sibling(2)],
      })
      expect(masked.block).toBe(true)
      expect(masked.findings[0].kind).toBe('incomplete-passes')
    })

    it('an UNPARSABLE pass claim poisons the shortcut too (round-6 pass 2)', () => {
      // `pass: { total: 2, index: "x" }` was no pass row to the old shape test
      // — it neither composed nor poisoned, and the sound pass-less sibling
      // cleared the commit past it. A pass field that exists at all was written
      // to claim a split; what cannot be validated blocks.
      for (const pass of [{ total: 2, index: 'x' }, { total: 'x' }, {}, 'garbage']) {
        const v = evaluateMechanismReview({
          baseline: 'b',
          head: 'h',
          pendingCommits: [commit(covered)],
          records: [
            record({ pass, at: MERGE_ACCOUNTING_SINCE + 1500 }),
            record({ at: MERGE_ACCOUNTING_SINCE + 9000 }),
          ],
        })
        expect(v.block, JSON.stringify(pass)).toBe(true)
      }
    })

    it('does not let malformed rows pose as a complete composition', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [
          record({ pass: { index: 0, total: 2, files: [MECH] }, at: MERGE_ACCOUNTING_SINCE + 1500 }),
          record({ pass: { index: 99, total: 2, files: [MECH] }, at: MERGE_ACCOUNTING_SINCE + 1600 }),
        ],
      })
      expect(v.block).toBe(true)
    })

    it('does not let a pass of a self-review compose anything', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 2, { model: MAIN.trailerName }), pass(2, 2, { model: MAIN.trailerName })],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('self-review')
    })

    it('does not let a pass-less record stand beside a split whose pass rows are UNSOUND', () => {
      // A pass row excluded as a self-review composes nothing, but it still
      // WITNESSES the measurement that this range needed a split — reading the
      // split off `sound` alone let a pass-less record by a different model
      // clear the whole range beside it (cross-vendor review, fourth round).
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 2, { model: MAIN.trailerName }), record({ at: MERGE_ACCOUNTING_SINCE + 9000 })],
      })
      expect(v.block).toBe(true)
    })

    // THE HOLE THE FIRST CROSS-VENDOR ROUND FOUND: the count of passes was the
    // whole check, so any two records marked 1/2 and 2/2 cleared the commit —
    // whatever files they named, and even when they both named the same one.
    it('BLOCKS when every pass is on record but none of them names what the commit changed', () => {
      const elsewhere = (index, total) =>
        record({
          pass: { index, total, files: [`scripts/f${index}.mjs`] },
          at: MERGE_ACCOUNTING_SINCE + 2000 + index,
          rangeFiles: [MECH, 'scripts/f1.mjs', 'scripts/f2.mjs'],
        })
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [elsewhere(1, 2), elsewhere(2, 2)],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('incomplete-passes')
      expect(v.findings[0].passes.uncovered).toEqual(['scripts/pre-push-gate-core.mjs'])
      const text = formatMechanismReviewVerdict(v)
      expect(text).toContain('nobody read them')
      expect(text).toContain('scripts/pre-push-gate-core.mjs')
      // …and it does not claim a pass is missing, because none is.
      expect(text).not.toContain('missing pass')
    })

    it('BLOCKS when both passes name the SAME file', () => {
      const same = (index, total) =>
        record({
          pass: { index, total, files: ['scripts/f1.mjs'] },
          at: MERGE_ACCOUNTING_SINCE + 3000 + index,
        })
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [same(1, 2), same(2, 2)],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('incomplete-passes')
    })

    // A file the plan calls UNCOVERABLE (no round can hold even its diff) is in
    // no pass at all, so a complete-looking composition must not clear the commit
    // that touched it.
    it('BLOCKS while a file BEYOND the reach of any pass went unnamed', () => {
      const beyond = commit({ ...covered, files: ['scripts/pre-push-gate-core.mjs', 'scripts/huge-guard.mjs'] })
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [beyond],
        records: [pass(1, 2), pass(2, 2)],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].passes.uncovered).toEqual(['scripts/huge-guard.mjs'])
      expect(formatMechanismReviewVerdict(v)).toContain('scripts/huge-guard.mjs')
    })

    it('CLEARS when the passes name more than the commit itself touched', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 2), pass(2, 2)],
      })
      expect(v.block).toBe(false)
    })

    it('does not mix two different splits of the same sha into one coverage', () => {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [pass(1, 2), pass(2, 3), pass(3, 3)],
      })
      expect(v.block).toBe(true)
      expect(v.findings[0].kind).toBe('incomplete-passes')
    })

    it('lets a complete same-boundary replan supersede a stale incomplete split', () => {
      const old = [
        pass(1, 3, { pass: { index: 1, total: 3, files: ['old-a.mjs'], endState: 'c'.repeat(40) } }),
        pass(2, 3, { pass: { index: 2, total: 3, files: ['old-b.mjs'], endState: 'c'.repeat(40) } }),
      ]
      const replanned = [
        pass(1, 2, {
          pass: {
            index: 1,
            total: 2,
            files: ['scripts/pre-push-gate-core.mjs'],
            endState: 'c'.repeat(40),
          },
        }),
        pass(2, 2, {
          pass: { index: 2, total: 2, files: ['reviewed-context.mjs'], endState: 'c'.repeat(40) },
        }),
      ]
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit(covered)],
        records: [...old, ...replanned],
      })

      expect(v.block).toBe(false)
      expect(v.findings).toEqual([])
    })

    it('does not let an unrelated descendant file split poison a complete exact-sha replan', () => {
      const descendant = 'd'.repeat(40)
      const exact = [pass(1, 2), pass(2, 2)]
      const unrelated = [1, 2].map((index) => record({
        sha: descendant,
        containedShas: new Set(['c'.repeat(40), descendant]),
        pass: {
          index,
          total: 2,
          files: [`docs/unrelated-${index}.md`],
          endState: descendant,
        },
        at: MERGE_ACCOUNTING_SINCE + 5000 + index,
      }))
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: descendant,
        pendingCommits: [commit({ ...covered, coveringRecordShas: ['c'.repeat(40), descendant] })],
        records: [...exact, ...unrelated],
      })

      expect(v.block).toBe(false)
      expect(v.findings).toEqual([])
    })
  })
})

// ---------------------------------------------------------------------------
// THE ARGUMENT PARSER (point 540). The case that cost the work: `--point 298`
// handed to a CLI that did not know the flag, dropped without a word, so the
// criticality gate reported "no review recorded for this point" while the
// verdict for that commit sat in the ledger.
// ---------------------------------------------------------------------------
describe('parseArgs — a known command line', () => {
  const full = [
    '--record', 'abc1234',
    '--model', SCARCE.displayName,
    '--verdict', 'merge',
    '--evidence', 'read the core against its spec',
    '--point', '298',
  ]

  it("parses the full record form into the record builder's own field names", () => {
    const p = parseArgs(full)
    expect(p.ok, p.errors.join('\n')).toBe(true)
    expect(p.mode).toBe('record')
    expect(p.values).toEqual({
      sha: 'abc1234',
      model: SCARCE.displayName,
      verdict: 'merge',
      evidence: 'read the core against its spec',
      point: '298',
    })
  })

  it('does not care in which order the flags arrive', () => {
    const p = parseArgs(['--point', '298', '--verdict', 'merge', '--record', 'abc1234'])
    expect(p.ok, p.errors.join('\n')).toBe(true)
    expect(p.values.point).toBe('298')
    expect(p.values.sha).toBe('abc1234')
  })

  it('reads --list and the bare invocation as the same ledger read', () => {
    for (const argv of [['--list'], []]) {
      const p = parseArgs(argv)
      expect(p.ok, p.errors.join('\n')).toBe(true)
      expect(p.mode).toBe('list')
    }
  })

  it('takes a value that merely LOOKS odd — a lone dash, a number, spaces', () => {
    const p = parseArgs(['--record', 'abc1234', '--model', '-x 4.8', '--evidence', '  spaced  '])
    expect(p.ok, p.errors.join('\n')).toBe(true)
    expect(p.values.model).toBe('-x 4.8')
    expect(p.values.evidence).toBe('  spaced  ')
  })

  it('leaves the REQUIRED-flag question to validateRecord, whose usage is unchanged', () => {
    // Omitting --verdict is not a PARSE error: the parser judges only what it
    // was given, so the one message naming the required set stays in one place.
    const p = parseArgs(['--record', 'abc1234'])
    expect(p.ok, p.errors.join('\n')).toBe(true)
    expect(p.values.verdict).toBeUndefined()
    const v = validateRecord({ sha: 'abc1234' })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toContain('--verdict')
  })
})

describe('parseArgs — an argument it does not recognise', () => {
  it('refuses an unknown flag and NAMES it, rather than dropping it', () => {
    const p = parseArgs(['--record', 'abc1234', '--status'])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toContain('unknown flag --status')
  })

  it('names EVERY unknown flag, not only the first', () => {
    const p = parseArgs(['--frobnicate', '--wibble'])
    expect(p.ok).toBe(false)
    const text = p.errors.join('\n')
    expect(text).toContain('--frobnicate')
    expect(text).toContain('--wibble')
  })

  it('reports a MISSPELLED known flag and points at the one that was meant', () => {
    // The exact shape of the failure this point exists for: one letter off, and
    // the value behind it disappears.
    const p = parseArgs(['--record', 'abc1234', '--poin', '298'])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toContain('unknown flag --poin')
    expect(p.errors.join('\n')).toContain('did you mean --point')
    expect(p.values.point).toBeUndefined()
  })

  it('reports an ABBREVIATED known flag the same way', () => {
    const p = parseArgs(['--mod', SCARCE.displayName])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toContain('unknown flag --mod')
    expect(p.errors.join('\n')).toContain('did you mean --model')
  })

  it('does not report the swallowed value of an unknown flag a SECOND time', () => {
    const p = parseArgs(['--poin', '298'])
    expect(p.errors).toHaveLength(1)
  })

  it('suggests nothing when nothing is close — a wrong guess is worse than none', () => {
    const p = parseArgs(['--status'])
    expect(p.errors.join('\n')).toContain('unknown flag --status')
    expect(p.errors.join('\n')).not.toContain('did you mean')
  })

  it('refuses a stray argument that belongs to no flag', () => {
    const p = parseArgs(['--record', 'abc1234', 'leftover'])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toContain('leftover')
  })

  it('refuses the --flag=value form instead of reading it as an unknown flag', () => {
    const p = parseArgs(['--point=298'])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toContain('--point <value>')
  })

  it('refuses a flag given twice, where one value would vanish silently', () => {
    const p = parseArgs(['--point', '298', '--point', '540'])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toContain('--point given more than once')
  })

  it('refuses a flag whose value is missing at the end of the line', () => {
    const p = parseArgs(['--record'])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toContain('--record expects a value')
  })

  it('refuses a flag whose value is swallowed by the NEXT flag', () => {
    const p = parseArgs(['--evidence', '--verdict', 'merge'])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toContain('--evidence expects a value')
  })

  it('refuses --list mixed with the record flags — they are different commands', () => {
    const p = parseArgs(['--list', '--record', 'abc1234'])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toMatch(/one or the other/)
  })

  it('refuses an unknown flag even beside --list, which used to short-circuit', () => {
    const p = parseArgs(['--list', '--wibble'])
    expect(p.ok).toBe(false)
    expect(p.errors.join('\n')).toContain('--wibble')
  })

  it('never throws on rubbish input', () => {
    for (const argv of [null, undefined, ['--'], ['---'], ['', ' '], [42]]) {
      expect(() => parseArgs(argv)).not.toThrow()
    }
  })
})

describe('the flag surface itself', () => {
  it('nearestFlag returns a KNOWN flag or nothing at all', () => {
    for (const token of ['--poin', '--mod', '--reccord', '--zzzzzzzzzz', '']) {
      const near = nearestFlag(token)
      if (near) expect(KNOWN_FLAGS.has(near)).toBe(true)
    }
  })

  it('formatArgErrors names every refusal on its own line', () => {
    const text = formatArgErrors(['unknown flag --a', 'unknown flag --b'])
    expect(text).toContain('--a')
    expect(text).toContain('--b')
    expect(text.split('\n').length).toBeGreaterThan(2)
  })

  it('knows the pass flags, and lands their values where the record reads them', () => {
    const p = parseArgs([
      '--record', 'abc1234', '--pass', '1/3', '--pass-files', 'a.mjs,b.mjs',
    ])
    expect(p.ok).toBe(true)
    expect(p.values.pass).toBe('1/3')
    expect(p.values.passFiles).toBe('a.mjs,b.mjs')
    expect(p.values).not.toHaveProperty('passCommits')
    expect(parseArgs(['--record', 'abc1234', '--pass-commits', 'aaaaaaa']).ok).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// THE PASS COMPOSITION (point 714). A range whose material no single review
// round can hold is reviewed in passes over the FILE SET, and a record that
// names one pass must say which files it read — or it claims a coverage nobody
// can check.
// ---------------------------------------------------------------------------
describe('validatePass', () => {
  it('REFUSES a spaced list rather than trimming it into different paths', () => {
    // ` scripts/b.mjs` and `scripts/b.mjs` are two legal paths; the old trim
    // collapsed them, and a coverage union then looked complete over a path
    // nobody named (cross-vendor review, third round).
    const v = validatePass({ pass: '2/4', passFiles: 'scripts/a.mjs, scripts/b.mjs' })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toContain('C-quoted')
  })

  it('REFUSES leading whitespace on the FIRST token — the outer trim used to eat it', () => {
    // ` scripts/a.mjs` is a legal path distinct from `scripts/a.mjs`; trimming
    // the whole list before parsing let the first token cover the wrong file
    // (cross-vendor review, fourth round).
    const v = validatePass({ pass: '1/2', passFiles: ' scripts/a.mjs,scripts/b.mjs' })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toContain('whitespace')
  })

  it('REFUSES trailing whitespace on the LAST token for the same reason', () => {
    const v = validatePass({ pass: '1/2', passFiles: 'scripts/a.mjs,scripts/b.mjs ' })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toContain('whitespace')
  })

  it('reads a C-QUOTED path byte-exact — comma, quote and edge space included', () => {
    const v = validatePass({ pass: '1/2', passFiles: '"scripts/git-hooks/check ",plain.mjs,"a,b.mjs"' })
    expect(v.ok).toBe(true)
    expect(v.pass.files).toEqual(['scripts/git-hooks/check ', 'plain.mjs', 'a,b.mjs'])
  })

  it('accepts a pass that names its number, its total and its files', () => {
    const v = validatePass({ pass: '2/4', passFiles: 'scripts/a.mjs,scripts/b.mjs' })
    expect(v.ok).toBe(true)
    expect(v.pass).toEqual({ index: 2, total: 4, files: ['scripts/a.mjs', 'scripts/b.mjs'] })
  })

  it('is silent on an ordinary record, which names no pass at all', () => {
    expect(validatePass({})).toEqual({ ok: true, errors: [], pass: null })
    expect(validatePass({ pass: '', passFiles: '' }).pass).toBeNull()
  })

  it('REFUSES a pass that does not say what it read', () => {
    const v = validatePass({ pass: '1/2' })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toContain('--pass-files')
  })

  it('REFUSES a file list belonging to no pass', () => {
    const v = validatePass({ passFiles: 'scripts/a.mjs' })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toContain('--pass')
  })

  it('accepts a bounded one-pass end-state file scope', () => {
    expect(validatePass({ pass: '1/1', passFiles: 'scripts/a.mjs' })).toEqual({
      ok: true,
      errors: [],
      pass: { index: 1, total: 1, files: ['scripts/a.mjs'] },
    })
  })

  it('REFUSES a pass number outside its own split, and a malformed spec', () => {
    expect(validatePass({ pass: '5/3', passFiles: 'a.mjs' }).ok).toBe(false)
    expect(validatePass({ pass: 'two of three', passFiles: 'a.mjs' }).ok).toBe(false)
  })

  it('REFUSES a file list of nothing but separators', () => {
    expect(validatePass({ pass: '1/2', passFiles: ' , , ' }).ok).toBe(false)
  })

  it('is asked by validateRecord, so a broken pass cannot be WRITTEN', () => {
    const base = {
      sha: 'a'.repeat(40),
      model: CROSS.retired[2],
      verdict: 'merge',
      evidence: 'read both scripts of this pass end to end',
      mode: 'review',
      authoredBy: MAIN.trailerName,
    }
    expect(validateRecord({ ...base, pass: '1/2', passFiles: 'scripts/a.mjs' }).ok).toBe(true)
    expect(validateRecord({ ...base, pass: '1/2' }).ok).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// THE FOUR-EYES MODE (point 541). Only the convergent half had an enforcer;
// nothing recorded whether a DIVERGENT step ran blind parallel or as a review of
// an already-finished list. No guard can detect that, so the recorder asks.
// ---------------------------------------------------------------------------
describe('validateMode', () => {
  it('names both modes of CLAUDE.md §6 and nothing else', () => {
    expect(MODES).toEqual(['review', 'blind-parallel'])
    expect(BLIND_PARALLEL).toBe('blind-parallel')
    for (const mode of MODES) expect(validateMode({ mode }).ok).toBe(true)
  })

  it('REFUSES a missing mode instead of defaulting one, and names the choice', () => {
    for (const mode of [undefined, '', '   ', null]) {
      const v = validateMode({ mode })
      expect(v.ok).toBe(false)
      const text = v.errors.join('\n')
      expect(text).toContain('--mode')
      // The refusal has to state WHICH two, or it only says "you forgot
      // something" — the reader then guesses, which is what 540 is about.
      for (const m of MODES) expect(text).toContain(m)
      expect(text).toMatch(/no default/i)
    }
  })

  it('refuses a mode that is neither, naming what was given', () => {
    const v = validateMode({ mode: 'four-eyes' })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toContain('four-eyes')
  })

  it('accepts the same-model fallback framing under blind-parallel', () => {
    const v = validateMode({
      mode: 'blind-parallel',
      framing: 'second run framed as a maintainer inheriting the code',
    })
    expect(v.ok, v.errors.join('\n')).toBe(true)
  })

  it('REJECTS that framing under a review, where it would describe nothing', () => {
    const v = validateMode({ mode: 'review', framing: 'second run framed as a hostile tester' })
    expect(v.ok).toBe(false)
    const text = v.errors.join('\n')
    expect(text).toContain('--framing')
    expect(text).toMatch(/meaningless/)
    expect(text).toContain('blind-parallel')
  })

  it('refuses a token framing — a stance, not a word', () => {
    expect(validateMode({ mode: 'blind-parallel', framing: 'x' }).ok).toBe(false)
  })

  it('does not blame the framing when the mode itself is missing', () => {
    // Two errors for one mistake sends the reader to fix the wrong flag.
    const v = validateMode({ framing: 'framed as a player trying to break it' })
    expect(v.errors.filter((e) => e.includes('meaningless'))).toHaveLength(0)
  })
})

describe('validateRecord carries the mode', () => {
  const good = {
    sha: 'a'.repeat(40),
    model: CROSS.retired[2],
    verdict: 'merge',
    evidence: 'read the core and the wrapper against the spec',
    authoredBy: MAIN.trailerName,
  }

  it('refuses an otherwise complete record that names no mode', () => {
    const v = validateRecord(good)
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toContain('--mode')
  })

  /** A blind-parallel record names the third model AND carries the count. */
  const counted = {
    mode: 'blind-parallel',
    mergedBy: SCARCE.displayName,
    accounting: '7 A + 5 B entries → 9 union entries (6 merged, 4 only A, 2 only B): every input entry accounted for',
  }

  it('accepts it once the mode is named', () => {
    expect(validateRecord({ ...good, mode: 'review' })).toEqual({ ok: true, errors: [] })
    expect(validateRecord({ ...good, ...counted }).ok, validateRecord({ ...good, ...counted }).errors).toBe(true)
  })

  it('derives an Astra merger and the weaker switch reason while Fable is off', () => {
    const input = {
      sha: 'a'.repeat(40),
      model: CROSS.displayName,
      verdict: 'merge',
      evidence: 'read both independent lists against the same invariants',
      authoredBy: MAIN.trailerName,
      mode: 'blind-parallel',
      accounting: counted.accounting,
      fableState: SCARCE_OFF,
    }
    expect(validateRecord(input).ok, validateRecord(input).errors).toBe(true)
    expect(resolveMergePolicy({ ...input, authors: [input.model, input.authoredBy] })).toMatchObject({
      mergedBy: CROSS.displayName,
      mergeFallback: expect.stringContaining('node scripts/lane-switch.mjs --status'),
      errors: [],
    })
    expect(validateRecord({ ...input, mergedBy: SCARCE.displayName }).ok).toBe(false)
  })

  // THE RETIRED LANE STILL VALIDATES (point 1061). A blind record naming
  // the cross lane's retired name is history, and history keeps clearing. Since point
  // 1393 a retired name IS its lane, so the merger derived for it today (the lane's
  // current model) is that half's author and owes the switch's self-merge reason.
  it('keeps a retired-name blind record valid, and derives the self-merge reason for it', () => {
    const historical = {
      sha: 'a'.repeat(40),
      model: CROSS.retired[2],
      verdict: 'merge',
      evidence: 'read both independent lists against the same invariants',
      authoredBy: MAIN.trailerName,
      mode: 'blind-parallel',
      accounting: counted.accounting,
      fableState: SCARCE_OFF,
    }
    expect(validateRecord(historical).ok, validateRecord(historical).errors).toBe(true)
    expect(resolveMergePolicy({ ...historical, authors: [historical.model, historical.authoredBy] })).toMatchObject({
      mergedBy: CROSS.displayName,
      mergeFallback: expect.stringContaining('--status'),
      errors: [],
    })
  })

  it('refuses a blind-parallel record that names no merging model', () => {
    const v = validateRecord({ ...good, ...counted, mergedBy: '' })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toMatch(/no merging model named/i)
  })

  it('refuses a merge by either of the two models that wrote the lists', () => {
    for (const who of [CROSS.retired[2], MAIN.trailerName]) {
      const v = validateRecord({ ...good, ...counted, mergedBy: who })
      expect(v.ok, who).toBe(false)
      expect(v.errors.join('\n')).toMatch(/may not merge them/i)
    }
  })

  it('refuses a merge by a SECOND model named in the trailers, not only the first', () => {
    // modelFromTrailers reads one author; a commit can name two, and the second
    // must not be able to merge its own list (four-eyes finding on this point).
    const v = validateRecord({
      ...good,
      ...counted,
      authors: [MAIN.trailerName, SCARCE.trailerName],
      mergedBy: SCARCE.displayName,
    })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toMatch(/may not merge them/i)
  })

  it('REFUSES A BLIND-PARALLEL RECORD WITH NO COUNT, and one whose count did not balance', () => {
    const v = validateRecord({ ...good, ...counted, accounting: '' })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toMatch(/COUNTED, not trusted/)
    const red = validateRecord({
      ...good,
      ...counted,
      accounting: '7 A + 5 B entries → 8 union entries: 1 accounting error(s) — the union does not account',
    })
    expect(red.ok).toBe(false)
    expect(red.errors.join('\n')).toMatch(/not the line blind-merge.mjs prints/)
    expect(validateRecord({ ...good, ...counted, accounting: 'I merged them carefully' }).ok).toBe(false)
  })

  it('lets the recorded two-model fallback through, and refuses one naming no model', () => {
    const fb = { ...good, ...counted, mergedBy: MAIN.trailerName }
    expect(validateRecord({ ...fb, mergeFallback: `${SCARCE.displayName} was unreachable all session` }).ok).toBe(true)
    expect(validateRecord({ ...fb, mergeFallback: 'nobody else was around' }).ok).toBe(false)
    expect(validateRecord({ ...fb, mergeFallback: 'none' }).ok).toBe(false)
  })

  it('refuses a merging model or a count under a review, which folds nothing', () => {
    const v = validateRecord({ ...good, mode: 'review', mergedBy: CROSS.retired[2] })
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toMatch(/meaningless under --mode review/i)
    const c = validateRecord({ ...good, mode: 'review', accounting: counted.accounting })
    expect(c.ok).toBe(false)
    expect(c.errors.join('\n')).toMatch(/--accounting is meaningless/i)
  })

  it('does not blame the merger when the mode itself is missing', () => {
    // Same reason as the framing: two errors for one mistake sends the reader
    // to fix the wrong flag.
    expect(validateRecord(good).errors.filter((e) => /merg|accounting/i.test(e))).toHaveLength(0)
  })

  it('reads every Claude co-author out of the trailers, not just the first', () => {
    expect(modelsFromTrailers(`${MAIN.trailerName} <a@b>; ${SCARCE.trailerName} <c@d>`)).toEqual([
      `${MAIN.trailerName} <a@b>`,
      `${SCARCE.trailerName} <c@d>`,
    ])
    expect(modelsFromTrailers('Someone Else <x@y>')).toEqual([])
    // The single-author read stays what it was — the gate compares one to one.
    expect(modelFromTrailers(`${MAIN.trailerName} <a@b>; ${SCARCE.trailerName} <c@d>`)).toBe(`${MAIN.trailerName} <a@b>`)
  })

  it('still refuses a self-review, whichever mode is claimed', () => {
    for (const mode of MODES) {
      const v = validateRecord({ ...good, model: MAIN.trailerName, mode })
      expect(v.ok).toBe(false)
      expect(v.errors.join(' ')).toMatch(/SAME-VENDOR REVIEW is refused/)
    }
  })
})

describe('the mode and reviewer identity are required on every clearance path', () => {
  const legacy = (over = {}) => ({
    sha: 'r'.repeat(40),
    model: CROSS.retired[2],
    verdict: 'merge',
    evidence: 'a verdict recorded before --mode existed',
    at: 1_710_000_000_000,
    ...over,
  })
  const commit = (over = {}) => ({
    sha: '1'.repeat(40),
    subject: 'change a guard',
    authorModel: MAIN.trailerName,
    files: ['scripts/demo-guard.mjs'],
    coveringRecordShas: ['r'.repeat(40)],
    ...over,
  })

  it('refuses a row that carries no mode at all', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit()],
      records: [legacy()],
    })
    expect(v.block, formatMechanismReviewVerdict(v)).toBe(true)
  })

  it('preserves identity-less rows from before the recorder required that evidence', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit()],
      records: [legacy({ mode: 'review' })],
    })
    expect(v.block).toBe(false)
  })

  it('a wrong-SCALE timestamp cannot stand either — the ledger domain is milliseconds (round-5 pass 1)', () => {
    // `at: 1`, or a seconds-scale epoch, is positive and finite — and loses
    // every "later than" comparison, so a refusal dated that way could be read
    // as answered by an earlier merge on a descendant.
    const base = {
      sha: 'c'.repeat(40),
      model: CROSS.retired[2],
      authoredBy: trailerFor('main'),
      evidence: 'checked the guard change against its spec end to end',
      mode: 'review',
      verdict: 'merge',
    }
    for (const at of [1, 1_787_027_296, 4_102_444_800_001]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
        records: [{ ...base, at }],
      })
      expect(v.block, `at=${at}`).toBe(true)
    }
  })

  it('a malformed-timestamp REFUSAL poisons the commit — a valid merge cannot clear past it (final round)', () => {
    // The suppression path: the bad-at do-not-merge fell out of wellFormed and
    // the valid (even older) merge stood alone.
    const base = {
      sha: 'c'.repeat(40),
      model: CROSS.retired[2],
      authoredBy: trailerFor('main'),
      evidence: 'checked the guard change against its spec end to end',
      mode: 'review',
    }
    for (const at of [1, 'unknown', null]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
        records: [
          { ...base, verdict: 'merge', at: MERGE_ACCOUNTING_SINCE + 5000 },
          { ...base, verdict: 'do-not-merge', at },
        ],
      })
      expect(v.block, `at=${String(at)}`).toBe(true)
      expect(v.findings[0].kind).toBe('malformed-record')
      expect(formatMechanismReviewVerdict(v)).toContain('cannot be ORDERED')
    }
  })

  it('a carried row stands only with the wrapper’s verification stamp (delta rounds)', () => {
    // The gates re-measure a carry's blob identity (verifyCarried) and stamp
    // it: unstamped or failed, a carried clearing composes nothing and a
    // carried refusal poisons — a hand-edited carry clears nothing.
    const base = {
      sha: 'c'.repeat(40),
      model: CROSS.retired[2],
      authoredBy: trailerFor('main'),
      evidence: 'CARRIED from abcdef0 (blobs verified identical): read the whole pass',
      mode: 'review',
      verdict: 'merge',
      at: MERGE_ACCOUNTING_SINCE + 5000,
      carried: { from: 'a'.repeat(40) },
      reviewerAuthorship: {
        status: 'unverified',
        claimedModel: CROSS.retired[2],
        reason: 'external CLI reviewer',
      },
    }
    for (const stamp of [{}, { carriedVerified: false }, { carriedVerified: 'yes' }]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
        records: [{ ...base, ...stamp }],
      })
      expect(v.block, JSON.stringify(stamp)).toBe(true)
    }
    const verified = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [{ ...base, carriedVerified: true }],
    })
    expect(verified.block).toBe(false)
    // …and an UNVERIFIED carried refusal poisons rather than vanishing.
    const poisoned = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [
        { ...base, carriedVerified: true },
        { ...base, verdict: 'do-not-merge', at: MERGE_ACCOUNTING_SINCE + 9000, carriedVerified: false },
      ],
    })
    expect(poisoned.block).toBe(true)
    expect(poisoned.findings[0].kind).toBe('malformed-record')
  })

  it('a coerced non-string field never reads as a named reviewer or evidence (landing round)', () => {
    // `model: {}` coerces to '[object Object]' and walked the emptiness test;
    // `evidence: {}` walked the length test the same way. Neither may clear.
    for (const over of [{ model: {} }, { evidence: {} }, { evidence: ['long enough as an array'] }]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
        records: [
          {
            sha: 'c'.repeat(40),
            model: CROSS.retired[2],
            authoredBy: trailerFor('main'),
            evidence: 'checked the guard change against its spec end to end',
            mode: 'review',
            verdict: 'merge',
            at: MERGE_ACCOUNTING_SINCE + 5000,
            ...over,
          },
        ],
      })
      expect(v.block, JSON.stringify(over)).toBe(true)
    }
  })

  it('a whitespace-decorated refusal verdict poisons rather than vanishing (landing round)', () => {
    const base = {
      sha: 'c'.repeat(40),
      model: CROSS.retired[2],
      authoredBy: trailerFor('main'),
      evidence: 'checked the guard change against its spec end to end',
      mode: 'review',
    }
    for (const verdict of ['do-not-merge ', ' do-not-merge', 'Do-Not-Merge']) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
        records: [
          { ...base, verdict: 'merge', at: MERGE_ACCOUNTING_SINCE + 5000 },
          { ...base, verdict, at: MERGE_ACCOUNTING_SINCE + 9000 },
        ],
      })
      expect(v.block, JSON.stringify(verdict)).toBe(true)
      expect(v.findings[0].kind).toBe('malformed-record')
    }
  })

  it('an unsound REFUSAL cannot vanish behind an older complete composition (landing round)', () => {
    // The suppression path pass 2 named: a newer hand-edited do-not-merge pass
    // row with a valid timestamp but a mode the recorder refuses fell out of
    // `sound`, composed no incomplete composition and poisoned nothing — and
    // the older complete merge composition cleared the commit past it. Every
    // well-formedness criterion now poisons a refusal, mode included.
    const base = {
      sha: 'c'.repeat(40),
      model: CROSS.retired[2],
      authoredBy: trailerFor('main'),
      evidence: 'checked the guard change against its spec end to end',
      rangeFiles: ['scripts/demo-guard.mjs', 'scripts/other.mjs'],
    }
    for (const bad of [
      { mode: 'bogus' },
      { model: '' },
      { evidence: 'no' },
    ]) {
      const v = evaluateMechanismReview({
        baseline: 'b',
        head: 'h',
        pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
        records: [
          {
            ...base,
            mode: 'review',
            verdict: 'merge',
            at: MERGE_ACCOUNTING_SINCE + 5000,
            pass: { index: 1, total: 2, files: ['scripts/demo-guard.mjs'] },
          },
          {
            ...base,
            mode: 'review',
            verdict: 'merge',
            at: MERGE_ACCOUNTING_SINCE + 6000,
            pass: { index: 2, total: 2, files: ['scripts/other.mjs'] },
          },
          {
            ...base,
            mode: 'review',
            verdict: 'do-not-merge',
            at: MERGE_ACCOUNTING_SINCE + 9000,
            pass: { index: 1, total: 2, files: ['scripts/demo-guard.mjs'] },
            ...bad,
          },
        ],
      })
      expect(v.block, JSON.stringify(bad)).toBe(true)
      expect(v.findings[0].kind, JSON.stringify(bad)).toBe('malformed-record')
    }
  })

  it('a non-finite timestamp cannot hide a later do-not-merge (round-3 pass 1)', () => {
    // Every "latest verdict" reduction compares Number(at), and NaN loses
    // every comparison — a hand-made merge row with at:"unknown" stayed
    // "latest" past a later, finite-dated refusal and cleared it.
    const base = {
      sha: 'c'.repeat(40),
      model: CROSS.retired[2],
      authoredBy: trailerFor('main'),
      evidence: 'checked the guard change against its spec end to end',
      mode: 'review',
    }
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit({ coveringRecordShas: ['c'.repeat(40)] })],
      records: [
        { ...base, verdict: 'merge', at: 'unknown' },
        { ...base, verdict: 'do-not-merge', at: MERGE_ACCOUNTING_SINCE + 5000 },
      ],
    })
    expect(v.block).toBe(true)
    expect(v.findings[0].kind).toBe('do-not-merge')
  })

  it('refuses an unknown mode whatever the row’s era — the recorder would never have written it', () => {
    // Round-2 pass 1 reversed the "presence, not value" reading: the recorder
    // and this gate version together in one tree, so a mode this file does not
    // know can only have arrived by hand, and a legitimately newer mode arrives
    // WITH the MODES entry that names it.
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [commit()],
      records: [legacy({ mode: 'nonsense-from-a-hand-edit' })],
    })
    expect(v.block).toBe(true)
  })
})

describe('the refusal teaches the command that actually works', () => {
  it('offers only a code-reading review as the clearance remedy', () => {
    const v = evaluateMechanismReview({
      baseline: 'b',
      head: 'h',
      pendingCommits: [
        {
          sha: '1'.repeat(40),
          subject: 'change a guard',
          authorModel: MAIN.trailerName,
          files: ['scripts/demo-guard.mjs'],
          coveringRecordShas: [],
        },
      ],
      records: [],
    })
    const text = formatMechanismReviewVerdict(v)
    expect(text).toContain('--mode review')
    expect(text).not.toContain('--mode <review|blind-parallel>')
  })
})

// WHICH CHECKOUT'S LEDGER (point 780). The I/O half asks git for the toplevel;
// this is what it does with the answer.
describe('the ledger path of a checkout', () => {
  it('resolves the relative ledger against the toplevel it was given', () => {
    expect(ledgerPathFrom('/repo/.claude/worktrees/point-780')).toBe(
      resolve('/repo/.claude/worktrees/point-780', LEDGER_RELATIVE_PATH),
    )
    expect(ledgerPathFrom('/repo')).toBe(resolve('/repo', LEDGER_RELATIVE_PATH))
  })

  it('answers null rather than another tree when git names no toplevel', () => {
    // The cross-vendor review of this very point: a fallback checkout is the
    // same silent cross-tree write, only quieter. There is no ledger here.
    for (const nothing of [null, undefined, '']) expect(ledgerPathFrom(nothing)).toBe(null)
  })

  it('uses the toplevel exactly as git gave it, spaces and all', () => {
    // Trimming would rename a legitimate POSIX directory into a different one.
    expect(ledgerPathFrom('/repo/odd name ')).toBe(resolve('/repo/odd name ', LEDGER_RELATIVE_PATH))
    expect(ledgerPathFrom('   ')).toBe(resolve('   ', LEDGER_RELATIVE_PATH))
  })
})

describe('a recorded merge is re-judged by the halves it names', () => {
  const base = {
    mode: BLIND_PARALLEL,
    at: MERGE_ACCOUNTING_SINCE + 1,
    model: CROSS.retired[2],
    accounting: '14 A + 56 B entries → 61 union entries (18 merged, 5 only A, 47 only B): every input entry accounted for',
  }
  // The union commit is Claude's, because Claude performed the merge and committed
  // it. The trailer proxy therefore reads Claude as an author of the material.
  const commit = { authorModels: [`${MAIN.trailerName} (1M context)`] }

  it('accepts the merger only when VERIFIED halves leave it untainted, whoever committed the union', () => {
    const record = { ...base, mergedBy: MAIN.trailerName, halfAuthors: [SCARCE.displayName, CROSS.retired[2]], halfAuthorsVerified: true }
    expect(mergeProblem(record, commit)).toBe('')
  })

  it('POISONS a half-author claim the repository did not confirm — hand-edited names buy nothing', () => {
    // The ledger is hand-editable: two fabricated names excluding the merger
    // would otherwise bypass the self-merge fence. An unverified claim is a
    // problem in itself — not trusted, and not silently degraded to the proxy,
    // which would let a forger probe wordings until one passes.
    const forged = { ...base, mergedBy: MAIN.trailerName, halfAuthors: [SCARCE.displayName, CROSS.retired[2]] }
    expect(mergeProblem(forged, commit)).toBe('unverified-halves')
    const stampedFalse = { ...forged, halfAuthorsVerified: false }
    expect(mergeProblem(stampedFalse, commit)).toBe('unverified-halves')
    // And the stamp is an affirmative true, not any truthy value.
    expect(mergeProblem({ ...forged, halfAuthorsVerified: 'yes' }, commit)).toBe('unverified-halves')
  })

  it('would have condemned that same merge on the commit trailers alone', () => {
    // Without the halves the gate falls back to the proxy and calls the accepted
    // merge a self-merge — the recorder and the gate disagreeing by construction.
    const record = { ...base, mergedBy: MAIN.trailerName }
    expect(mergeProblem(record, commit)).toBe('self-merge')
  })

  it('still refuses a merger the verified halves name as an author', () => {
    const record = { ...base, mergedBy: CROSS.retired[2], halfAuthors: [SCARCE.displayName, CROSS.retired[2]], halfAuthorsVerified: true }
    expect(mergeProblem(record, commit)).toBe('self-merge')
  })

  it('a verified half list that does not name both authors still falls back to the proxy', () => {
    const record = { ...base, mergedBy: MAIN.trailerName, halfAuthors: [SCARCE.displayName], halfAuthorsVerified: true }
    expect(mergeProblem(record, commit)).toBe('self-merge')
  })
})
