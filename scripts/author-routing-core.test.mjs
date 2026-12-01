// Pins the authoring-lane decision (point 667).
//
// Every case is a shape the real work order actually holds — the routing was
// measured against all 170 open points before these were written, and the one
// finding that measurement produced (the process phrase, below) is here as a
// regression case rather than as a remembered exception.
import { describe, expect, it } from 'vitest'
import {
  AUTHORING_FRAMINGS,
  AUTHORING_COMMISSION_KIND,
  authorRoundHistory,
  authorLaneFor,
  SCARCE_ESCALATION_ROUNDS,
  formatAuthorRoundHistory,
  formatLaneReport,
  HARD_MARKERS,
  LANE_MODEL,
  AUTHOR_LANES,
  laneTagIn,
  nextAuthoringStep,
  SPEC_EXAMINATION_ROUND,
  specExaminerFor,
  unsuccessfulReviewRounds,
  VERIFICATION_MARKERS,
} from './author-routing-core.mjs'
import { readState, writeState } from './lane-switch-core.mjs'
import { CROSS, MAIN, VENDORS, trailerFor } from './model-lanes.mjs'

const scarce = (state) => readState(JSON.stringify(writeState(state, { why: 'test decision', by: 'test', now: 1 })))
const OFF = scarce('off')
const ON = scarce('on')
// A round authored under the cross lane's retired name (the name ledger rows carry).
const RETIRED_CROSS_TRAILER = `${CROSS.retired.at(-2)} <${VENDORS[CROSS.vendor].trailerAddress}>`
const decision = (input = {}) => authorLaneFor({ scarceState: OFF, ...input })
const lane = (body, extra = {}) => decision({ body, ...extra }).lane

describe('authorLaneFor — which lane authors a point', () => {
  it('sends the mechanical and mid-difficulty work to the cross lane, which is the point', () => {
    expect(lane('THE DEPLOY DIES ON A FROZEN TAG’S FLAKY DOWNLOAD. Retry the fetch three times.')).toBe('cross')
    expect(lane('The board card says "stand" for a point nobody is working on. Say what it is.')).toBe('cross')
    // No signal at all is the mechanical case, not a reason to hold the work back.
    expect(lane('')).toBe('cross')
    expect(decision()).toMatchObject({ lane: 'cross', model: CROSS.displayName })
  })

  it('sends the hard cases straight to the cross lane, in CLAUDE.md §6’s own words (user 18.08.2026)', () => {
    for (const body of [
      'This is difficult: the lock is taken twice.',
      'A complex rebuild of the launcher.',
      'The step is error-prone and has failed twice.',
      'There is a race condition between the tick and the claim.',
      'The concurrency of two owners is the whole problem.',
      'A deadlock between the hook and the gate.',
      'A migration of every recorded review row.',
    ]) {
      expect(lane(body), body).toBe('cross')
    }
    expect(decision({ body: 'A complex rebuild.' }).why[0]).toMatch(/hard case \(complex\)/)
    // Neither of the two lanes this used to take: not the scarce lane from the start (its
    // weekly pool is the scarcest, 17.08.) and no longer held back for the main lane.
    expect(decision({ body: 'A complex rebuild.' }).why[0]).toMatch(/straight to the cross lane/)
    // AND IT OUTRANKS THE VERIFICATION LANE (user 18.08.2026, asked explicitly):
    // a hard picture point is authored by the cross lane too — the main session judges the
    // picture whoever wrote the code, so only the authoring moves.
    expect(lane('A complex screenshot problem on both backends.')).toBe('cross')
  })

  it('treats a HIGH-criticality tag as a hard case by definition', () => {
    expect(lane('Anything at all.', { criticality: 'high' })).toBe('cross')
    expect(lane('The screenshot must hold.', { criticality: 'high' })).toBe('cross')
    // …and med/low/none leave the decision to the text.
    expect(lane('Anything at all.', { criticality: 'med' })).toBe('cross')
    expect(lane('Anything at all.', { criticality: 'low' })).toBe('cross')
    expect(lane('Anything at all.', { criticality: null })).toBe('cross')
  })

  it('routes a point whose VERIFICATION is the work to the cross lane and still reports it (point 1602)', () => {
    for (const body of [
      'The screenshot must show the chief’s hut.',
      'The picture is wrong: the river shows steps.',
      'It must hold on both backends.',
      'The WebGPU path never reaches the shader.',
      'Run the browser suite for the place scene.',
      'The aesthetic verdict is the user’s.',
    ]) {
      const d = decision({ body })
      expect(d.lane, body).toBe('cross')
      expect(d.signals.verification.length, body).toBeGreaterThan(0)
    }
    // The cloud switch still keeps unmarked work, picture work included, on the main lane.
    expect(lane('The screenshot must show the chief’s hut.', { venue: 'cloud' })).toBe('main')
    // …but the explicit doors keep their precedence over the cloud venue.
    const shot = 'The screenshot must show the chief’s hut.'
    expect(lane(`${shot}\nAuthor lane: cross`, { venue: 'cloud' })).toBe('cross')
    expect(
      authorLaneFor({ body: `${shot}\nAuthor lane: cross`, venue: 'cloud', scarceState: ON, reworkRounds: SCARCE_ESCALATION_ROUNDS }).lane,
    ).toBe('scarce')
    expect(
      authorLaneFor({ body: `${shot}\nAuthor lane: cross`, venue: 'cloud', scarceState: ON, reworkRounds: SCARCE_ESCALATION_ROUNDS, override: 'cross' }).lane,
    ).toBe('cross')
  })

  it('does NOT read the workflow’s own phrase as picture work (measured 13.08.2026)', () => {
    // The finding from routing all 170 open points: CLAUDE.md §6 says Claude
    // "runs the suites, judges the picture and lands", so every point that merely
    // MENTIONS the workflow routed itself away from the cross lane — point 667,
    // which builds this file, first among them.
    const body =
      'Where the cross lane authors, the main chain reviews, runs the suites, judges the picture and lands. ' +
      'The commit trailer names the cross lane and the guard learns the reversed direction.'
    expect(lane(body)).toBe('cross')
    expect(decision({ body }).signals.verification).toEqual([])
    expect(lane('The picture judgment stays with the main session.')).toBe('cross')
    // A point whose SUBJECT really is the picture still says so in its own words.
    expect(decision({ body: 'Claude judges the picture. The picture shows a black horizon on WebGL.' }).signals.verification).toEqual(['picture', 'WebGL'])
    expect(decision({ body: 'The picture judgment stays with the main session.' }).signals.verification).toEqual([])
  })

  it('keeps every pre-boundary rework in the lane its other signals demand', () => {
    for (let reworkRounds = 0; reworkRounds < SCARCE_ESCALATION_ROUNDS; reworkRounds += 1) {
      expect(lane('Something mechanical.', { reworkRounds }), `ordinary round ${reworkRounds}`).toBe('cross')
      expect(
        lane('A complex screenshot problem.', { criticality: 'high', reworkRounds }),
        `hard/HIGH round ${reworkRounds}`,
      ).toBe('cross')
      expect(lane('A screenshot point.', { reworkRounds }), `verification round ${reworkRounds}`).toBe('cross')
    }
  })

  it('sends nothing to the scarce lane at the boundary while the switch refuses it', () => {
    const reworkRounds = SCARCE_ESCALATION_ROUNDS
    // Past the threshold the point stays in the lane its other signals demand.
    expect(lane('Something mechanical.', { reworkRounds })).toBe('cross')
    expect(lane('A complex screenshot problem.', { criticality: 'high', reworkRounds })).toBe('cross')
    expect(lane('Something mechanical.\nAuthor lane: sol', { reworkRounds })).toBe('cross')
    expect(lane('A picture point.\nAuthor lane: opus', { reworkRounds })).toBe('main')
    expect(lane('x', { reworkRounds, override: 'cross' })).toBe('cross')
    // Neither explicit door bypasses the one shared decision.
    expect(decision({ body: 'x\nAuthor lane: fable', reworkRounds: 0 })).toMatchObject({ lane: '', refused: true })
    expect(decision({ body: 'x', reworkRounds: 0, override: 'scarce' })).toMatchObject({ lane: '', refused: true })
  })

  it('names the switch at every crossed round instead of hiding the boundary', () => {
    for (const reworkRounds of [SCARCE_ESCALATION_ROUNDS, SCARCE_ESCALATION_ROUNDS + 7]) {
      const why = decision({ body: 'x', reworkRounds }).why
      expect(why[0]).toBe('mechanical or mid-difficulty, and nothing marks it otherwise')
      expect(why[1]).toContain('node scripts/lane-switch.mjs --status')
      expect(why[1]).toContain('test decision')
    }
    // Below the threshold nothing is said about it at all.
    expect(decision({ body: 'x', reworkRounds: SCARCE_ESCALATION_ROUNDS - 1 }).why).toHaveLength(1)
  })

  it('admits the tag, override, and automatic boundary while the switch allows the scarce lane', () => {
    expect(authorLaneFor({ body: 'x\nAuthor lane: fable', scarceState: ON })).toMatchObject({ lane: 'scarce', refused: false })
    expect(authorLaneFor({ body: 'x', override: 'scarce', scarceState: ON })).toMatchObject({ lane: 'scarce' })
    expect(authorLaneFor({ body: 'x', reworkRounds: SCARCE_ESCALATION_ROUNDS, scarceState: ON })).toMatchObject({ lane: 'scarce' })
  })

  it('lets a point name its own lane, and a caller override even that', () => {
    expect(lane('A complex rebuild.\nAuthor lane: sol')).toBe('cross')
    expect(authorLaneFor({ body: 'Something mechanical.\nAuthor lane: fable', scarceState: ON }).lane).toBe('scarce')
    expect(lane('Something mechanical.\nAuthor lane: opus')).toBe('main')
    expect(lane('A complex rebuild.\nAuthor lane: sol', { override: 'main' })).toBe('main')
    // An override that is not a lane is no override at all.
    expect(lane('Something mechanical.', { override: 'haiku' })).toBe('cross')
    expect(authorLaneFor({ body: 'x', override: 'SCARCE', scarceState: ON }).lane).toBe('scarce')
  })

  it('reads a tag only as a LINE of its own, never inside a sentence', () => {
    // Checking the character before the tag was not enough (cross-vendor review,
    // P1): a quoted sentence mid-line stayed operative, so any document that
    // DESCRIBES the convention would route the points quoting it.
    expect(laneTagIn('the tag is written `Author lane: sol` in the spec')).toBe('')
    expect(laneTagIn('"use Author lane: sol for this example"')).toBe('')
    expect(laneTagIn('A complex rebuild. Author lane: sol')).toBe('')
    expect(laneTagIn('`Author lane: fable`')).toBe('')
    // …and the real thing, however it is bulleted or quoted as markdown.
    expect(laneTagIn('Author lane: fable')).toBe('scarce')
    expect(laneTagIn('  - Author lane: opus')).toBe('main')
    expect(laneTagIn('> Author lane: sol')).toBe('cross')
    // The LAST tag wins: a spec revises itself at the end.
    expect(laneTagIn('Author lane: sol\n… revised.\nAuthor lane: opus')).toBe('main')
    // Nor is a tag with prose after it a tag (third cross-vendor round): the
    // anchor had no end, so `Author lane: sol is the example spelling` routed.
    expect(laneTagIn('Author lane: sol is the example spelling')).toBe('')
    expect(laneTagIn('Author lane: sol.')).toBe('cross')
    // …and a FENCED example is an example, which is where a document shows one.
    expect(laneTagIn('The tag looks like this:\n```\nAuthor lane: sol\n```\n')).toBe('')
    expect(laneTagIn('~~~\nAuthor lane: fable\n~~~\nAuthor lane: opus')).toBe('main')
    // The fence remembers WHICH delimiter opened it (fourth round): a `~~~` in a
    // backtick block used to close it and make the next line an operative tag.
    expect(laneTagIn('```\nsome sample text\n~~~\nAuthor lane: sol\n```\n')).toBe('')
    // …and a longer opener is not closed by a shorter marker.
    expect(laneTagIn('````\n```\nAuthor lane: fable\n````\n')).toBe('')
    // A closer carries no info string and is barely indented (fifth round):
    // `~~~javascript` inside a block is content, not the end of it.
    expect(laneTagIn('~~~\n~~~javascript\nAuthor lane: sol\n~~~\n')).toBe('')
    expect(laneTagIn('```\n     ```\nAuthor lane: opus\n```\n')).toBe('')
    // …and the same indent rule binds the OPENER (sixth round): four spaces are
    // an indented code block, and reading one as a fence swallowed every line
    // after it — suppressing a REAL tag instead of an example.
    expect(laneTagIn('    ```\nAuthor lane: sol')).toBe('cross')
    expect(laneTagIn('   ```\nAuthor lane: sol\n   ```')).toBe('')
    // …and a TAB is four columns, not zero (seventh round).
    expect(laneTagIn('\t```\nAuthor lane: sol')).toBe('cross')
    expect(laneTagIn(' \t```\nAuthor lane: opus')).toBe('main')
    // A blockquote's markers are not indentation (eighth round): an ordinary
    // quoted example looked over-indented, and its tag became operative.
    expect(laneTagIn('   > ```\n   > Author lane: sol\n   > ```')).toBe('')
    expect(laneTagIn('> ```\n> Author lane: fable\n> ```')).toBe('')
  })

  it('reads a tag spelled with a lane role as well as with an older family word', () => {
    expect(laneTagIn('Author lane: cross')).toBe('cross')
    expect(laneTagIn('Author lane: main')).toBe('main')
    expect(laneTagIn('Author lane: scarce')).toBe('scarce')
    expect(laneTagIn('Author lane: nobody')).toBe('')
  })

  it('names the subjects its own comments promise (cross-vendor P1)', () => {
    // The list claimed locks and state migration and held only the noun. They
    // are hard subjects, so since 18.08.2026 they answer `cross` — the marker
    // still fires, only the lane it feeds changed.
    expect(lane('The batch lock is taken twice.')).toBe('cross')
    expect(lane('Migrating every recorded review row.')).toBe('cross')
    // …and "visually inspect" is how half the render points are written: still
    // reported as verification, and since point 1602 authored by the cross lane.
    expect(decision({ body: 'Visually inspect the horizon banding.' }).signals.verification.length).toBeGreaterThan(0)
    expect(lane('Visually inspect the horizon banding.')).toBe('cross')
  })

  it('reports every signal it saw, not only the deciding one', () => {
    const d = decision({ body: 'A complex screenshot problem.', criticality: 'med' })
    expect(d.signals).toMatchObject({ criticality: 'med', reworkRounds: 0 })
    expect(d.signals.hard).toEqual(['complex'])
    expect(d.signals.verification).toEqual(['screenshot'])
    // The two signals now answer DIFFERENTLY, and the order decides: hard wins,
    // so this point is the cross lane's while the verification signal is still reported.
    expect(d.lane).toBe('cross')
  })

  it('answers for every lane and cannot be handed something it throws on', () => {
    for (const l of AUTHOR_LANES) expect(LANE_MODEL[l]).toBeTruthy()
    for (const body of [null, undefined, 42, {}, []]) {
      expect(AUTHOR_LANES).toContain(decision({ body }).lane)
    }
    expect(HARD_MARKERS.length).toBeGreaterThan(0)
    expect(VERIFICATION_MARKERS.length).toBeGreaterThan(0)
  })
})

describe('unsuccessfulReviewRounds — completed ledger evidence only', () => {
  it('returns zero without records and counts only non-passing reviews for this point', () => {
    expect(unsuccessfulReviewRounds([], 726)).toBe(0)
    expect(
      unsuccessfulReviewRounds(
        [
          { point: 726, mode: 'review', verdict: 'merge' },
          { point: 726, mode: 'review', verdict: 'merge-with-fixes' },
          { point: 726, mode: 'review', verdict: 'do-not-merge' },
          { point: 725, mode: 'review', verdict: 'do-not-merge' },
          { point: 726, mode: 'blind-parallel', verdict: 'do-not-merge' },
        ],
        726,
      ),
    ).toBe(2)
  })

  it('does not turn aborted or short material into an unsuccessful round', () => {
    expect(
      unsuccessfulReviewRounds(
        [
          { point: 726, mode: 'review', verdict: 'do-not-merge', aborted: true },
          { point: 726, mode: 'review', verdict: 'do-not-merge', shortfall: { missing: ['x'] } },
          { point: 726, mode: 'review', verdict: 'do-not-merge', completed: false },
          { point: 726, mode: 'review', kind: 'shortfall' },
        ],
        726,
      ),
    ).toBe(0)
  })
})

describe('re-authoring rounds — decorrelated before the scarce lane', () => {
  const failed = (extra = {}) => ({
    point: 727,
    mode: 'review',
    verdict: 'do-not-merge',
    evidence: 'the reviewer found a concrete remaining defect',
    ...extra,
  })
  const commissioned = (round, authorFraming = '') => ({
    point: 727,
    kind: AUTHORING_COMMISSION_KIND,
    round,
    authorFraming,
  })

  it('commissions a point with no record as round zero, and round one without a framing', () => {
    const initial = nextAuthoringStep({ records: [], point: 727 })
    expect(initial).toMatchObject({ kind: 'commission', round: 0, framing: '' })

    const first = nextAuthoringStep({ records: [failed()], point: 727 })
    expect(first).toMatchObject({ kind: 'commission', round: 1, framing: '' })
  })

  it('decorrelates every ordinary round after the first from the one before it', () => {
    const records = [failed(), failed()]
    let preceding = ''
    for (let round = 2; round <= SCARCE_ESCALATION_ROUNDS - 2; round += 1) {
      const step = nextAuthoringStep({ records, point: 727 })
      expect(step).toMatchObject({ kind: 'commission', round })
      expect(AUTHORING_FRAMINGS).toContain(step.framing)
      expect(step.framing).not.toBe(preceding)
      records.push(failed({ authorFraming: step.framing }))
      preceding = step.framing
    }
  })

  it('reports an unframed or repeated later record as a repeat, not a fresh attempt', () => {
    const firstFraming = AUTHORING_FRAMINGS[0]
    const history = authorRoundHistory(
      [
        failed(),
        failed(),
        failed({ authorFraming: firstFraming }),
        failed({ authorFraming: firstFraming }),
      ],
      727,
    )
    expect(history.unsuccessfulRounds).toBe(4)
    expect(history.freshRounds).toBe(3)
    expect(history.rounds.map((round) => round.repeat)).toEqual([
      '',
      '',
      '',
      'the author framing repeats the preceding fresh round',
    ])
    const next = nextAuthoringStep({
      records: [
        failed(),
        failed(),
        failed({ authorFraming: firstFraming }),
        failed({ authorFraming: firstFraming }),
      ],
      point: 727,
    })
    expect(next).toMatchObject({ kind: 'commission', round: 4 })
    expect(next.framing).not.toBe(firstFraming)
  })

  it('counts every pre-mechanism review as a fresh attempt', () => {
    const records = Array.from({ length: 11 }, () => failed())
    const history = authorRoundHistory(records, 727)
    expect(history.unsuccessfulRounds).toBe(11)
    expect(history.freshRounds).toBe(11)
    expect(history.rounds.every((round) => !round.repeat)).toBe(true)
  })

  it('uses the durable commission when the later review omits its confirmation flag', () => {
    const history = authorRoundHistory(
      [failed(), failed(), commissioned(2, AUTHORING_FRAMINGS[0]), failed()],
      727,
    )
    expect(history.freshRounds).toBe(3)
    expect(history.rounds.at(-1)).toMatchObject({
      commissioned: true,
      framing: AUTHORING_FRAMINGS[0],
      repeat: '',
    })
  })

  it('still reports a governed later round whose commission carried no framing', () => {
    const records = [failed(), failed(), commissioned(2, AUTHORING_FRAMINGS[0]), failed(), commissioned(3), failed()]
    const history = authorRoundHistory(records, 727)
    expect(history.unsuccessfulRounds).toBe(4)
    expect(history.freshRounds).toBe(3)
    expect(history.rounds.at(-1).repeat).toBe('no author framing was recorded')

    const next = nextAuthoringStep({ records, point: 727 })
    expect(next).toMatchObject({ kind: 'commission', round: 4 })
    expect(next.framing).toBe(AUTHORING_FRAMINGS[1])
    records.push(commissioned(4, next.framing), failed())
    expect(authorRoundHistory(records, 727)).toMatchObject({ unsuccessfulRounds: 5, freshRounds: 4 })
    // Round 5 is an ordinary commission while the examination sits at
    // SPEC_EXAMINATION_ROUND; the transition itself is pinned symbolically by
    // the case below, so this one stays about the framing it reports.
    expect(nextAuthoringStep({ records, point: 727 })).toMatchObject({ kind: 'commission', round: 5 })
  })

  it('moves past an over-framed baseline round on the following ledger row', () => {
    const records = [commissioned(0, AUTHORING_FRAMINGS[0]), failed(), commissioned(1), failed()]
    const history = authorRoundHistory(records, 727)
    expect(history.freshRounds).toBe(1)
    expect(history.rounds[0].repeat).toBe('rounds zero and one must carry no author framing')
    expect(history.rounds[1]).toMatchObject({ freshRound: 1, repeat: '' })
    expect(nextAuthoringStep({ records, point: 727 })).toMatchObject({ kind: 'commission', round: 2 })
  })

  it('counts only the known hostile-tester framings as fresh later attempts', () => {
    const history = authorRoundHistory(
      [failed(), failed(), failed({ authorFraming: 'Take another ordinary look at the same implementation.' })],
      727,
    )
    expect(history.freshRounds).toBe(2)
    expect(history.rounds.at(-1).repeat).toMatch(/no recognized hostile-tester framing/)
  })

  it('returns the examination step immediately before the threshold, once only', () => {
    const records = [failed()]
    let framing = ''
    while (authorRoundHistory(records, 727).freshRounds < SPEC_EXAMINATION_ROUND) {
      const step = nextAuthoringStep({ records, point: 727 })
      framing = step.framing
      records.push(failed({ ...(framing ? { authorFraming: framing } : {}) }))
    }
    const examination = nextAuthoringStep({ records, point: 727 })
    expect(examination).toMatchObject({ kind: 'spec-examination', round: SPEC_EXAMINATION_ROUND })
    expect(examination.reason).toContain(`threshold of ${SCARCE_ESCALATION_ROUNDS}`)

    records.push({
      point: 727,
      mode: 'review',
      verdict: 'merge',
      specExamination: 'sound',
      evidence: 'the point and its generated brief are consistent with all findings',
    })
    const after = nextAuthoringStep({ records, point: 727 })
    expect(after).toMatchObject({ kind: 'commission', round: SPEC_EXAMINATION_ROUND })
    expect(after.framing).not.toBe(framing)
  })

  it('moves every boundary when the one escalation constant moves', () => {
    const alternateThreshold = SCARCE_ESCALATION_ROUNDS + 3
    const records = [failed()]
    while (authorRoundHistory(records, 727).freshRounds < alternateThreshold - 1) {
      const step = nextAuthoringStep({ records, point: 727, escalationRounds: alternateThreshold })
      expect(step.kind).toBe('commission')
      records.push(failed({ ...(step.framing ? { authorFraming: step.framing } : {}) }))
    }
    expect(nextAuthoringStep({ records, point: 727, escalationRounds: alternateThreshold })).toMatchObject({
      kind: 'spec-examination',
      round: alternateThreshold - 1,
    })
  })

  it('applies a numeric history override to the step boundary without inventing records', () => {
    expect(
      nextAuthoringStep({ records: [], point: 727, reworkRounds: SCARCE_ESCALATION_ROUNDS - 1 }),
    ).toMatchObject({ kind: 'spec-examination', round: SCARCE_ESCALATION_ROUNDS - 1 })
  })

  it('renders the count, every framing or repeat, and the examination as one reading', () => {
    const history = authorRoundHistory(
      [
        failed(),
        failed(),
        failed({ authorFraming: AUTHORING_FRAMINGS[0] }),
        commissioned(3),
        failed(),
        {
          point: 727,
          mode: 'review',
          verdict: 'merge',
          specExamination: 'sound',
          evidence: 'the difficulty is real',
        },
      ],
      727,
    )
    const report = formatAuthorRoundHistory(history)
    expect(report).toContain('4 unsuccessful round(s); 3 fresh attempt(s)')
    expect(report).toContain(`round 2: framing — ${AUTHORING_FRAMINGS[0]}`)
    expect(report).toContain('ledger review 4: REPEAT — no author framing was recorded')
    expect(report).toContain('spec examination: sound — the difficulty is real')
  })

  it('routes the examination to the vendor that did not author the rounds, never the scarce lane', () => {
    expect(specExaminerFor({ rounds: [{ authoredBy: RETIRED_CROSS_TRAILER }] })).toMatchObject({
      role: 'main',
      model: MAIN.displayName,
      route: 'main-read',
    })
    expect(specExaminerFor({ rounds: [{ authoredBy: trailerFor('main') }] })).toMatchObject({
      role: 'cross',
      model: CROSS.displayName,
      route: 'ask-lane',
    })
  })

  it('does not accept a malformed, aborted or same-vendor examination as the one reading', () => {
    const crossRound = failed({ authoredBy: RETIRED_CROSS_TRAILER })
    const examination = (extra = {}) => ({
      point: 727,
      mode: 'review',
      verdict: 'merge',
      model: MAIN.displayName,
      specExamination: 'sound',
      evidence: 'the point and brief agree with every finding',
      ...extra,
    })
    expect(authorRoundHistory([crossRound, examination({ aborted: true })], 727).examination).toBeNull()
    expect(authorRoundHistory([crossRound, examination({ model: CROSS.retired.at(-2) })], 727).examination).toBeNull()
    expect(authorRoundHistory([crossRound, examination()], 727).examination).toMatchObject({ specExamination: 'sound' })
  })
})

describe('formatLaneReport', () => {
  it('answers the question first: how much actually moves', () => {
    const rows = [
      { number: 1, lane: 'cross', why: ['mechanical'] },
      { number: 2, lane: 'cross', why: ['mechanical'] },
      { number: 3, lane: 'main', why: ['picture'] },
    ]
    const text = formatLaneReport(rows)
    expect(text.split('\n')[0]).toBe('author-routing: 3 open point(s) — cross 2 · scarce 0 · main 1 · blocked 0')
    expect(text).toMatch(/ {4}1 {2}cross {3}mechanical/)
    expect(formatLaneReport()).toContain('0 open point(s)')
  })
})

describe('authorLaneFor — the cloud venue (user 24.10.2026, no credit expiry since 29.10.2026)', () => {
  const MID = 'The board card says "stand" for a point nobody is working on. Say what it is.'

  it('routes unmarked mid-difficulty work to the main lane while the cloud venue is on, past the old credit expiry too', () => {
    const d = decision({ body: MID, venue: 'cloud' })
    expect(d).toMatchObject({ lane: 'main', model: MAIN.displayName })
    expect(d.why[0]).toMatch(/cloud switch is on/)
    expect(lane(MID, { venue: 'cloud', now: Date.parse('2026-11-06T00:00:00Z') })).toBe('main')
  })

  it('leaves the routing unchanged with the switch off or unusable', () => {
    expect(lane(MID, { venue: 'local' })).toBe('cross')
    expect(lane(MID)).toBe('cross')
  })

  it('keeps tags, HIGH criticality, hard cases and the scarce escalation where they were', () => {
    const cloud = { venue: 'cloud' }
    expect(lane('Fix it.\nAuthor lane: cross', cloud)).toBe('cross')
    expect(lane(MID, { ...cloud, criticality: 'high' })).toBe('cross')
    expect(lane('A complex rebuild of the launcher.', cloud)).toBe('cross')
    expect(decision({ body: MID, ...cloud, scarceState: ON, reworkRounds: SCARCE_ESCALATION_ROUNDS }).lane).toBe('scarce')
  })
})
