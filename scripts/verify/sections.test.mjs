// The section resolver (point 566). A browser suite's sections cost minutes to
// exercise for real, so what is proven here is the DECISION: which blocks a
// request selects, that a typo fails loud naming the candidates, that no
// argument is still the whole suite, and that a partial run is marked partial —
// and refused as recorded coverage (that half lives with the recorder's reader,
// scripts/render-verify-core.test.mjs).
import { describe, it, expect } from 'vitest'
import { coverageVerdict, narrowDiagnosis, sectionOfLine, sectionsForLines, listNonPredictive, listSections, makeSectionGate, planSectionRun, resolveSelection, resultSection, SECTION_ENV } from './sections.mjs'
import { runVerdict } from '../render-verify-core.mjs'
import { sectionTag } from '../section-tag-core.mjs'

/** A linear suite in miniature: each section does its own expensive setup and
 *  then its checks, exactly the shape the real suites have. Running it against a
 *  gate records what ACTUALLY executed. */
function runFakeSuite(gate) {
  const log = []
  const check = (name) => log.push(`check:${name}${gate.tag()}`)
  log.push('boot') // the prologue every run pays for
  if (gate.section('herds')) {
    log.push('setup:jump-to-serengeti')
    check('the herd streams in')
    check('no animal stands in water')
  }
  if (gate.section('crocodile')) {
    log.push('setup:jump-to-river')
    check('the lurking crocodile is hidden')
  }
  if (gate.section('labels')) {
    log.push('setup:jump-to-cairo')
    check('the region label reads')
  }
  return log
}

const SECTIONS = ['herds', 'crocodile', 'labels']

describe('section entry reporting', () => {
  it.each([
    [null, SECTIONS],
    ['crocodile', ['crocodile']],
  ])('reports only entered sections for selection %s', (requested, expected) => {
    const entered = []
    const gate = makeSectionGate({ sections: SECTIONS, requested, onEnter: (name) => {
      expect(gate.currentSection()).toBe(name)
      entered.push(name)
    } })
    runFakeSuite(gate)
    expect(entered).toEqual(expected)
  })
})

describe('listSections — the declarations are read from the source', () => {
  it('lists every declared section once, in run order', () => {
    const source = [
      "if (section('herds')) {",
      '  // --- something ---',
      '}',
      'if (section("crocodile")) {}',
      "if (section('labels')) {}",
    ].join('\n')
    expect(listSections(source)).toEqual(SECTIONS)
  })

  it('ignores a method call that merely ends in the same word', () => {
    expect(listSections("gate.section('herds')\nx.subsection('nope')")).toEqual([])
  })

  it('de-duplicates and survives a source with none at all', () => {
    expect(listSections("section('a')\nsection('a')")).toEqual(['a'])
    expect(listSections('')).toEqual([])
    expect(listSections(null)).toEqual([])
  })

  it('uses the same legal-name grammar as the tag generator', () => {
    expect(listSections("section('legal-name-2')\nsection('two words')")).toEqual(['legal-name-2'])
    expect(sectionTag('legal-name-2')).toBe(' [--section=legal-name-2]')
    for (const name of ['two words', ' leading', 'UPPER', '', '-leading']) {
      expect(() => sectionTag(name), name).toThrow(/invalid section name/)
    }
  })

  // A suite explains its own shape in prose, and that prose names the call. Read
  // as text, `enrichments` therefore declared a 40th section 'x' that no block
  // could execute: a sweep ran it, the candidate list on a typo named it, and
  // only the unrun() debt at the end of the run made it fail rather than pass
  // green having asserted nothing.
  it('does not read a declaration out of a COMMENT', () => {
    const source = [
      "// the shape is `if (section('x')) { … }`",
      '/* a block comment mentioning',
      '   section("nope") too */',
      "if (section('real')) {}",
    ].join('\n')
    expect(listSections(source)).toEqual(['real'])
  })

  it('does not read one out of a STRING or a regex either', () => {
    expect(listSections("const help = \"try section('ghost')\"\nif (section('real')) {}")).toEqual(['real'])
    expect(listSections("const RE = /section\\('spook'\\)/\nif (section('real')) {}")).toEqual(['real'])
  })

  it('still finds a declaration on the same line as a trailing comment', () => {
    expect(listSections("if (section('real')) { // like section('ghost')\n}")).toEqual(['real'])
  })
})

describe('resolveSelection — what a --section request means', () => {
  it('runs everything when nothing is requested', () => {
    for (const requested of [null, undefined, '', '   ']) {
      const v = resolveSelection({ sections: SECTIONS, requested })
      expect(v).toMatchObject({ ok: true, partial: false, requested: null })
    }
  })

  it('accepts a declared name and marks the run partial', () => {
    expect(resolveSelection({ sections: SECTIONS, requested: 'crocodile' })).toMatchObject({
      ok: true, partial: true, requested: 'crocodile',
    })
  })

  it('refuses an unknown name and NAMES the sections that exist', () => {
    const v = resolveSelection({ sections: SECTIONS, requested: 'crocodil', suite: 'enrichments' })
    expect(v.ok).toBe(false)
    expect(v.message).toContain('unknown section "crocodil"')
    expect(v.message).toContain('enrichments')
    for (const s of SECTIONS) expect(v.message).toContain(s)
  })

  it('refuses a request against a suite that is not sectioned yet', () => {
    const v = resolveSelection({ sections: [], requested: 'anything', suite: 'gamepad' })
    expect(v.ok).toBe(false)
    expect(v.message).toContain('gamepad')
    expect(v.message).toContain('no sections')
  })
})

describe('planSectionRun — the shape of the command line', () => {
  const SUITES = ['flow', 'enrichments', 'polish']

  it('passes a command line that is not asking for a section at all', () => {
    expect(planSectionRun({ tier: 'large', filter: [], section: null, knownSuites: SUITES })).toMatchObject({
      ok: true, suite: null,
    })
  })

  it('accepts one suite plus an attached value', () => {
    expect(planSectionRun({ filter: ['enrichments'], section: 'rivers', knownSuites: SUITES })).toMatchObject({
      ok: true, suite: 'enrichments',
    })
  })

  it('refuses an empty value — `--section` bare and `--section=` alike', () => {
    const v = planSectionRun({ filter: ['enrichments'], section: '', knownSuites: SUITES })
    expect(v.ok).toBe(false)
    // The wording must fit BOTH shapes: `--section` bare (whose value would have
    // read as a second suite) and `--section=` with nothing after it, for which
    // "attach the value" would be a wrong diagnosis.
    expect(v.message).toContain('--section=<name>')
    expect(v.message).toContain('NAME')
  })

  it('refuses a tier: a tier is a coverage claim, one section is the opposite', () => {
    for (const tier of ['small', 'large']) {
      const v = planSectionRun({ tier, filter: ['enrichments'], section: 'rivers', knownSuites: SUITES })
      expect(v.ok).toBe(false)
      expect(v.message).toContain(tier)
    }
  })

  it('refuses none, two, or an unknown suite beside it', () => {
    for (const filter of [[], ['enrichments', 'polish'], ['nosuch']]) {
      const v = planSectionRun({ filter, section: 'rivers', knownSuites: SUITES })
      expect(v.ok).toBe(false)
      expect(v.message).toContain('exactly ONE suite')
    }
  })
})

describe('the gate — a known name runs exactly its setup and its checks', () => {
  it('runs one section whole and nothing else', () => {
    const gate = makeSectionGate({ sections: SECTIONS, requested: 'crocodile', suite: 'enrichments' })
    expect(runFakeSuite(gate)).toEqual([
      'boot',
      'setup:jump-to-river',
      'check:the lurking crocodile is hidden [--section=crocodile]',
    ])
    expect(gate.ran()).toEqual(['crocodile'])
  })

  it('runs every section, in order, when nothing is requested', () => {
    const gate = makeSectionGate({ sections: SECTIONS, suite: 'enrichments' })
    const log = runFakeSuite(gate)
    expect(log.filter((l) => l.startsWith('setup:'))).toHaveLength(3)
    expect(log.filter((l) => l.startsWith('check:'))).toHaveLength(4)
    expect(gate.ran()).toEqual(SECTIONS)
  })

  it('tags each result line with the section it sits in — never the previous one', () => {
    const gate = makeSectionGate({ sections: SECTIONS, suite: 'enrichments' })
    const log = runFakeSuite(gate).filter((l) => l.startsWith('check:'))
    expect(log[0]).toContain('[--section=herds]')
    expect(log[2]).toContain('[--section=crocodile]')
    expect(log[3]).toContain('[--section=labels]')
    expect(resultSection()).toBe('labels')
  })

  it('tags nothing before the first section — the boot prologue belongs to none', () => {
    const gate = makeSectionGate({ sections: SECTIONS, suite: 'enrichments' })
    expect(gate.tag()).toBe('')
    expect(gate.currentSection()).toBe(null)
    expect(resultSection()).toBe(null)
  })

  it('throws with the candidate list on an unknown name', () => {
    expect(() => makeSectionGate({ sections: SECTIONS, requested: 'nope', suite: 'enrichments' })).toThrow(
      /unknown section "nope"[\s\S]*crocodile/,
    )
  })

  it('flags a partial run and says so in a banner; a whole run has none', () => {
    const partial = makeSectionGate({ sections: SECTIONS, requested: 'labels', suite: 'enrichments' })
    expect(partial.partial).toBe(true)
    expect(partial.banner()).toContain('PARTIAL RUN')
    expect(partial.banner()).toContain('NOT suite coverage')
    const whole = makeSectionGate({ sections: SECTIONS, suite: 'enrichments' })
    expect(whole.partial).toBe(false)
    expect(whole.banner()).toBe(null)
  })

  it('names the env var the runner sets', () => {
    expect(SECTION_ENV).toBe('VERIFY_SECTION')
  })
})

describe('a selected section that never RAN is a failure, not a quiet pass', () => {
  it('owes nothing once the section has executed', () => {
    const gate = makeSectionGate({ sections: SECTIONS, requested: 'crocodile', suite: 'enrichments' })
    runFakeSuite(gate)
    expect(gate.unrun()).toBe(null)
  })

  it('owes nothing on a whole run', () => {
    const gate = makeSectionGate({ sections: SECTIONS, suite: 'enrichments' })
    runFakeSuite(gate)
    expect(gate.unrun()).toBe(null)
  })

  it('reports the debt when the declared block never executed', () => {
    // listSections reads the source as TEXT, so a name surviving only inside a
    // comment — or behind a branch the run never reaches — passes the up-front
    // check. Without this the suite would boot, assert nothing and exit 0.
    const gate = makeSectionGate({ sections: SECTIONS, requested: 'labels', suite: 'enrichments' })
    gate.section('herds') // the run reaches every block EXCEPT the requested one
    gate.section('crocodile')
    expect(gate.unrun()).toContain('"labels"')
    expect(gate.unrun()).toContain('never ran')
  })

  it('reports it even when NO block ran at all', () => {
    const gate = makeSectionGate({ sections: SECTIONS, requested: 'labels', suite: 'enrichments' })
    expect(gate.unrun()).toContain('nothing was verified')
  })
})

describe('a partial run is refused as recorded coverage', () => {
  it('never covers a backend, however clean it exited', () => {
    const clean = { backend: 'webgpu', suite: 'enrichments', exit: 0, at: 10 }
    expect(runVerdict(clean).covers).toBe(true)
    const v = runVerdict({ ...clean, partial: true, section: 'crocodile' })
    expect(v.covers).toBe(false)
    expect(v.status).toBe('partial')
    expect(v.unaccounted[0].name).toContain('crocodile')
  })
})

// ── NON-PREDICTIVE CHECKS (point 1086) ─────────────────────────────────────
describe('a check that declares it cannot predict the suite’s own reading', () => {
  const SRC = [
    "const { section, nonPredictive } = sectionGate()",
    "if (section('town-plan')) {",
    "  check('the lanes meet the gate', true)",
    "}",
    "if (section('adult-errands')) {",
    "  nonPredictive('the jar goes down EMPTY and comes back FULL', 'the pass cast ONE errand where the section casts many')",
    "  check('the jar goes down EMPTY and comes back FULL', true)",
    "}",
    "// prose: nonPredictive('phantom', 'written in a comment') declares nothing",
  ].join('\n')

  it('attaches the declaration to the section it stands in', () => {
    expect(listNonPredictive(SRC)).toEqual([
      {
        section: 'adult-errands',
        check: 'the jar goes down EMPTY and comes back FULL',
        why: 'the pass cast ONE errand where the section casts many',
      },
    ])
  })

  it('does not let prose declare one', () => {
    expect(listNonPredictive("// nonPredictive('x', 'y')")).toEqual([])
    expect(listNonPredictive("const s = \"nonPredictive('x', 'y')\"")).toEqual([])
  })

  it('marks the PASSING line of a narrow run, and nothing else', () => {
    const gate = makeSectionGate({ sections: ['adult-errands'], requested: 'adult-errands', suite: 'polish' })
    gate.section('adult-errands')
    gate.nonPredictive('the jar comes back FULL', 'the pass casts one errand')
    expect(gate.checkResult('the jar comes back FULL', true).note).toContain('NON-PREDICTIVE narrowly')
    // A standalone red retains its full force, and an undeclared check says nothing.
    expect(gate.checkResult('the jar comes back FULL', false).note).toBe('')
    expect(gate.checkResult('the lanes meet the gate', true).note).toBe('')
  })

  it('makes both outcomes advisory in the whole suite and leaves other checks decisive', () => {
    const gate = makeSectionGate({ sections: ['adult-errands'], requested: null, suite: 'polish' })
    gate.section('adult-errands')
    gate.nonPredictive('the jar comes back FULL', 'the pass casts one errand')
    for (const ok of [true, false]) {
      expect(gate.checkResult('the jar comes back FULL', ok)).toMatchObject({ status: 'NON-PREDICTIVE', failed: false })
      expect(gate.checkResult('the jar comes back FULL', ok).note).toContain(`observed ${ok ? 'pass' : 'fail'}`)
      expect(gate.checkResult('the lanes meet the gate', ok)).toEqual({ status: ok ? 'PASS' : 'FAIL', failed: !ok, note: '' })
    }
  })

  it('refuses a declaration without a check name or without a reason', () => {
    const gate = makeSectionGate({ sections: ['x'], requested: null, suite: 'polish' })
    expect(() => gate.nonPredictive('', 'why')).toThrow(/CHECK NAME/)
    expect(() => gate.nonPredictive('a check', '  ')).toThrow(/reason/)
  })
})

describe('a check that says how many subjects it actually saw (point 1136)', () => {
  const gateWith = (requested = null) => {
    const gate = makeSectionGate({ sections: ['adult-errands'], requested, suite: 'polish' })
    gate.section('adult-errands')
    return gate
  }
  const jar = 'the jar goes down EMPTY and comes back FULL'

  it('reads a well-formed declaration and decides covering by the named minimum', () => {
    expect(coverageVerdict({ subjects: 3, minimum: 2, what: 'water errands' }))
      .toEqual({ seen: 3, minimum: 2, what: 'water errands', covering: true })
    expect(coverageVerdict({ subjects: 2, minimum: 2, what: 'water errands' }).covering).toBe(true)
    expect(coverageVerdict({ subjects: 1, minimum: 2, what: 'water errands' }).covering).toBe(false)
    expect(coverageVerdict({ subjects: 0, minimum: 1, what: 'adult words' }).covering).toBe(false)
  })

  it('is null for every check that declares no coverage', () => {
    expect(coverageVerdict(null)).toBe(null)
    expect(coverageVerdict(undefined)).toBe(null)
  })

  it('refuses a declaration it cannot read, rather than quietly stopping to evaluate', () => {
    expect(() => coverageVerdict({ subjects: 1.5, minimum: 2, what: 'errands' })).toThrow(/whole subject count/)
    expect(() => coverageVerdict({ subjects: -1, minimum: 2, what: 'errands' })).toThrow(/whole subject count/)
    expect(() => coverageVerdict({ subjects: 'many', minimum: 2, what: 'errands' })).toThrow(/whole subject count/)
    expect(() => coverageVerdict({ subjects: 3, minimum: 0, what: 'errands' })).toThrow(/named minimum/)
    expect(() => coverageVerdict({ subjects: 3, minimum: 2, what: '  ' })).toThrow(/NAME what it counted/)
  })

  it('never CONVERTS a malformed count into a valid one', () => {
    // `Number(true)` is 1 and `Number(null)` is 0, so coercing before validating
    // manufactured a covering claim out of a broken declaration — one subject
    // against a minimum of one (cross-vendor round).
    expect(() => coverageVerdict({ subjects: true, minimum: true, what: 'errands' })).toThrow(/whole subject count/)
    expect(() => coverageVerdict({ subjects: null, minimum: 2, what: 'errands' })).toThrow(/whole subject count/)
    expect(() => coverageVerdict({ subjects: [3], minimum: 2, what: 'errands' })).toThrow(/whole subject count/)
    expect(() => coverageVerdict({ subjects: '3', minimum: 2, what: 'errands' })).toThrow(/whole subject count/)
    expect(() => coverageVerdict({ subjects: 3, minimum: true, what: 'errands' })).toThrow(/named minimum/)
    expect(() => coverageVerdict({ subjects: 3, minimum: '2', what: 'errands' })).toThrow(/named minimum/)
    expect(() => coverageVerdict({ subjects: 3, minimum: 2, what: 7 })).toThrow(/NAME what it counted/)
  })

  it('is NEITHER red nor green below the minimum, and says what it saw', () => {
    for (const ok of [true, false]) {
      const gate = gateWith()
      const r = gate.checkResult(jar, ok, { subjects: 1, minimum: 2, what: 'water errands' })
      expect(r).toMatchObject({ status: 'NOT-COVERING', failed: false })
      expect(r.note).toContain('1 of a needed 2 water errands seen')
      expect(r.note).toContain(`the observed ${ok ? 'pass' : 'fail'} decides nothing`)
    }
  })

  it('does the same in a NARROW run — a non-measurement is one in both contexts', () => {
    const r = gateWith('adult-errands').checkResult(jar, true, { subjects: 0, minimum: 2, what: 'water errands' })
    expect(r).toMatchObject({ status: 'NOT-COVERING', failed: false })
  })

  it('decides normally once the minimum is met, and still prints the count', () => {
    for (const ok of [true, false]) {
      const r = gateWith().checkResult(jar, ok, { subjects: 4, minimum: 2, what: 'water errands' })
      expect(r).toMatchObject({ status: ok ? 'PASS' : 'FAIL', failed: !ok })
      expect(r.note).toContain('[covering: 4 water errands seen, 2 needed]')
    }
  })

  it('outranks a NON-PREDICTIVE declaration, because it is measured and that is declared', () => {
    const gate = gateWith()
    gate.nonPredictive(jar, 'the pass casts one errand where the section casts many')
    expect(gate.checkResult(jar, true, { subjects: 0, minimum: 2, what: 'water errands' }).status).toBe('NOT-COVERING')
    // With the subjects actually there, the old declaration still speaks.
    const r = gate.checkResult(jar, true, { subjects: 5, minimum: 2, what: 'water errands' })
    expect(r.status).toBe('NON-PREDICTIVE')
    expect(r.note).toContain('[covering: 5 water errands seen')
  })

  it('collects the open questions so the suite can name them beside its verdict', () => {
    const gate = gateWith()
    gate.checkResult(jar, true, { subjects: 1, minimum: 2, what: 'water errands' })
    gate.checkResult('another check', true, { subjects: 9, minimum: 2, what: 'water errands' })
    gate.checkResult('a third', false, { subjects: 0, minimum: 1, what: 'adult words' })
    expect(gate.notCovering()).toEqual([
      { check: jar, section: 'adult-errands', seen: 1, minimum: 2, what: 'water errands', covering: false },
      { check: 'a third', section: 'adult-errands', seen: 0, minimum: 1, what: 'adult words', covering: false },
    ])
  })

  it('leaves every check that declares no coverage exactly as it was', () => {
    expect(gateWith().checkResult('the lanes meet the gate', true)).toEqual({ status: 'PASS', failed: false, note: '' })
    expect(gateWith().notCovering()).toEqual([])
  })
})

describe('a declaration whose prose carries the other quote', () => {
  it('is still read — each body excludes only its OWN delimiter', () => {
    // Excluding both quote characters lost every declaration written the
    // ordinary way. It declared itself at runtime and was invisible to the
    // ladder, so its narrow green went on being credited as honest — the exact
    // false confidence the declaration exists to stop.
    const found = listNonPredictive([
      "if (section('jars')) {",
      '  nonPredictive(\'jar\', "the suite\'s sampling differs")',
      '}',
    ].join('\n'))
    expect(found).toEqual([{ section: 'jars', check: 'jar', why: "the suite's sampling differs" }])
  })
})

describe('which section a changed line of a suite source belongs to', () => {
  const SRC = [
    "const check = (name, ok) => {}",   // 1 — the prologue every section pays for
    "if (section('town-plan')) {",      // 2
    "  check('a plan is drawn', true)", // 3
    '}',                                // 4
    "if (section('adult-errands')) {",  // 5
    "  check('a jar is filled', true)", // 6
    '}',                                // 7
  ].join('\n')

  it('reads the nearest declaration at or above the line', () => {
    expect(sectionsForLines(SRC, [3])).toEqual(['town-plan'])
    expect(sectionsForLines(SRC, [6])).toEqual(['adult-errands'])
    expect(sectionsForLines(SRC, [3, 6])).toEqual(['town-plan', 'adult-errands'])
  })

  it('answers null for the prologue, which every section pays for', () => {
    expect(sectionsForLines(SRC, [1])).toEqual([null])
  })

  it('is total on nothing at all', () => {
    expect(sectionsForLines('', [])).toEqual([])
    expect(sectionsForLines(null, [1])).toEqual([null])
  })
})

// ── the diagnosis narrowing (point 1126) ───────────────────────────────────
// A red asks "transient or defect?", and the flake retry and the baseline
// classification both used to ask it by replaying the WHOLE suite. What is
// proven here is the DECISION: which blocks answer the question, and — the half
// that matters — every case where the narrow reading may not stand in for the
// suite's and the caller must repeat the pass exactly as before.
describe('narrowDiagnosis', () => {
  const DECLARED = ['town-plan', 'adult-errands', 'children-tag', 'roof-clearance', 'campfire-shadows', 'giza-site']
  const red = (name, section) => ({ status: 'FAIL', name, detail: section === null ? 'saw 0' : `saw 0  ${sectionTag(section).trim()}` })

  it('names the blocks the red checks sit in, in the order the suite declares them', () => {
    const verdict = narrowDiagnosis({
      failures: [red('a jar is filled', 'adult-errands'), red('a plan is drawn', 'town-plan')],
      declared: DECLARED,
      suite: 'polish',
    })
    expect(verdict.whole).toBe(false)
    expect(verdict.sections).toEqual(['town-plan', 'adult-errands'])
  })

  it('folds several reds of one block into one run of it', () => {
    const verdict = narrowDiagnosis({
      failures: [red('a jar is filled', 'adult-errands'), red('the jar arrives', 'adult-errands')],
      declared: DECLARED,
    })
    expect(verdict.sections).toEqual(['adult-errands'])
  })

  it('refuses the narrowing when a red names no block at all', () => {
    const verdict = narrowDiagnosis({
      failures: [red('the boot reaches the menu', null), red('a plan is drawn', 'town-plan')],
      declared: DECLARED,
    })
    expect(verdict.whole).toBe(true)
    expect(verdict.sections).toEqual([])
    expect(verdict.why).toContain('names no section')
  })

  it('refuses a block the suite no longer declares', () => {
    const verdict = narrowDiagnosis({ failures: [red('a plan is drawn', 'old-block')], declared: DECLARED })
    expect(verdict.whole).toBe(true)
    expect(verdict.why).toContain('no longer declares')
  })

  it('refuses a check that declared its own narrow reading non-predictive', () => {
    const verdict = narrowDiagnosis({
      failures: [red('a jar is filled', 'adult-errands')],
      declared: DECLARED,
      nonPredictive: [{ section: 'adult-errands', check: 'a jar is filled', why: 'one errand is cast per pass' }],
    })
    expect(verdict.whole).toBe(true)
    expect(verdict.why).toContain('NON-PREDICTIVE')
  })

  it('leaves a non-predictive check of ANOTHER block alone', () => {
    const verdict = narrowDiagnosis({
      failures: [red('a plan is drawn', 'town-plan')],
      declared: DECLARED,
      nonPredictive: [{ section: 'adult-errands', check: 'a jar is filled', why: 'one errand is cast per pass' }],
    })
    expect(verdict.whole).toBe(false)
    expect(verdict.sections).toEqual(['town-plan'])
  })

  it('repeats the whole pass once half the suite is red — each block pays the prologue again', () => {
    const verdict = narrowDiagnosis({
      failures: DECLARED.slice(0, 3).map((s, i) => red(`check ${i}`, s)),
      declared: DECLARED,
    })
    expect(verdict.whole).toBe(true)
    expect(verdict.why).toContain('boot prologue')
  })

  it('answers whole for a suite that is not sectioned, and for no red at all', () => {
    expect(narrowDiagnosis({ failures: [red('x', 'town-plan')], declared: [] }).whole).toBe(true)
    expect(narrowDiagnosis({ failures: [], declared: DECLARED }).whole).toBe(true)
  })

  it('is total on nothing at all', () => {
    expect(narrowDiagnosis().whole).toBe(true)
    expect(narrowDiagnosis({ failures: null, declared: null, nonPredictive: null }).whole).toBe(true)
  })

  it('reads the tag out of a whole printed line, which is what --failed pastes', () => {
    expect(sectionOfLine(`FAIL  a jar is filled — saw 0${sectionTag('adult-errands')}`)).toBe('adult-errands')
    expect(sectionOfLine('FAIL  a jar is filled — saw 0')).toBe(null)
    expect(sectionOfLine(null)).toBe(null)
  })
})
