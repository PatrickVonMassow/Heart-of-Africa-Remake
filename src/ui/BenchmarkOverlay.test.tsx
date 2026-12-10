// In-game render benchmark (design.md §21.1, F8): the HUD half — F8 starts the
// lazily loaded runner and suppresses the browser default, Esc aborts a run and
// closes the result, and the progress/result modal is localized in both
// languages. The measurement itself is scripts/verify/benchmark.mjs.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, act } from '@testing-library/react'
import { Hud } from './Hud'
import { BenchmarkOverlay } from './BenchmarkOverlay'
import { en } from '../i18n/en'
import { de } from '../i18n/de'
import { useLocale } from '../i18n'
import { useUi } from '../state/ui'
import { useGame } from '../state/store'
import { freshGame, withWorld } from '../test/store'

const startBenchmark = vi.fn((_options: { diagnosis?: boolean }) => Promise.resolve())
vi.mock('../systems/benchmarkRun', () => ({
  startBenchmark: (options: { diagnosis?: boolean }) => startBenchmark(options),
}))

withWorld()

const progress = {
  config: 'ssao-off',
  configIndex: 3,
  configCount: 10,
  phase: 'desert-standing',
  framesDone: 900,
  framesTotal: 3000,
  remainingMs: 65000,
}

const lowProfile = {
  preset: {},
  headlinePhase: 'savanna-standing',
  phases: [],
  dominant: [
    { system: 'terrain', tris: 5000, meshes: 1, pct: 0.5 },
    { system: 'flora', tris: 3000, meshes: 1, pct: 0.3 },
  ],
}

const reportFile = (aborted = false, headline = 'gpu', reason = '', withLowProfile = false) => ({
  filename: 'hoa-bench-2026-07-24-webgpu.json',
  json: JSON.stringify({
    summary: ['line one', 'line two'],
    headline,
    gpuTiming: { available: headline === 'gpu', reason },
    rows: [],
    lowProfile: withLowProfile ? lowProfile : null,
  }),
  aborted,
})

beforeEach(() => {
  freshGame()
  useLocale.getState().setLang('en')
  useGame.setState({ hasCheckpoint: false })
  useUi.setState({ benchProgress: null, benchReport: null, benchAbort: false, diagnosisPicker: false, dialog: null, stateDumpOpen: false })
  startBenchmark.mockClear()
})
afterEach(() => {
  useLocale.getState().setLang('en')
  useUi.setState({ benchProgress: null, benchReport: null, benchAbort: false, diagnosisPicker: false })
})

const keyDown = (code: string, shiftKey = false) => {
  const event = new KeyboardEvent('keydown', { code, cancelable: true, shiftKey })
  act(() => {
    window.dispatchEvent(event)
  })
  return event
}

describe('F8 benchmark shortcut (design.md §21.1)', () => {
  it('starts the lazily loaded benchmark and prevents the browser default', async () => {
    render(<Hud />)
    const event = keyDown('F8')
    expect(event.defaultPrevented).toBe(true)
    // The runner is imported dynamically — let the import microtask settle.
    await act(async () => {
      await Promise.resolve()
    })
    expect(startBenchmark).toHaveBeenCalledExactlyOnceWith({})
  })

  it('uses Shift+F8 to open the preset selection without starting any sweep', async () => {
    render(<Hud />)
    const event = keyDown('F8', true)
    expect(event.defaultPrevented).toBe(true)
    await act(async () => {
      await Promise.resolve()
    })
    expect(useUi.getState().diagnosisPicker).toBe(true)
    expect(startBenchmark).not.toHaveBeenCalled()
  })

  it('starts one diagnosis over every checked preset in run order', async () => {
    useUi.setState({ detailLevel: 'medium' })
    render(<><Hud /><BenchmarkOverlay /></>)
    keyDown('F8', true)
    const box = (name: string) => document.querySelector<HTMLInputElement>(`.bench-picker input[name="${name}"]`)!
    expect(box('medium').checked).toBe(true)
    expect(box('low').checked).toBe(false)
    act(() => box('high').click())
    act(() => document.querySelector<HTMLButtonElement>('.bench-picker-start')!.click())
    await act(async () => {
      await Promise.resolve()
    })
    expect(startBenchmark).toHaveBeenCalledExactlyOnceWith({ diagnosis: true, presets: ['medium', 'high'] })
    expect(useUi.getState().diagnosisPicker).toBe(false)
  })

  it('refuses to start with no preset checked, and Esc or cancel closes the selection', () => {
    useUi.setState({ detailLevel: 'low' })
    render(<><Hud /><BenchmarkOverlay /></>)
    keyDown('F8', true)
    act(() => document.querySelector<HTMLInputElement>('.bench-picker input[name="low"]')!.click())
    expect(document.querySelector<HTMLButtonElement>('.bench-picker-start')!.disabled).toBe(true)
    keyDown('Escape')
    expect(document.querySelector('.bench-picker')).toBeNull()
    keyDown('F8', true)
    act(() => document.querySelector<HTMLButtonElement>('.bench-picker-cancel')!.click())
    expect(useUi.getState().diagnosisPicker).toBe(false)
    expect(startBenchmark).not.toHaveBeenCalled()
  })

  it('labels the selection in German', () => {
    useLocale.getState().setLang('de')
    useUi.setState({ diagnosisPicker: true })
    render(<BenchmarkOverlay />)
    expect(document.querySelector('.bench-picker h3')!.textContent).toBe(de.benchmark.diagnosisPicker.title)
    expect(document.querySelector('.bench-picker')!.textContent).toContain('Mittel')
  })

  it('does not start a second run while one is in progress or its report is up', async () => {
    render(<Hud />)
    act(() => useUi.getState().setBenchProgress(progress))
    keyDown('F8')
    act(() => {
      useUi.getState().setBenchProgress(null)
      useUi.getState().setBenchReport(reportFile())
    })
    keyDown('F8')
    await act(async () => {
      await Promise.resolve()
    })
    expect(startBenchmark).not.toHaveBeenCalled()
  })

  it('Esc aborts a running benchmark, then closes the report', () => {
    render(<Hud />)
    act(() => useUi.getState().setBenchProgress(progress))
    keyDown('Escape')
    expect(useUi.getState().benchAbort).toBe(true)
    act(() => {
      useUi.getState().setBenchProgress(null)
      useUi.getState().setBenchReport(reportFile())
    })
    keyDown('Escape')
    expect(useUi.getState().benchReport).toBeNull()
  })
})

describe('benchmark overlay (design.md §21.1, §17.4)', () => {
  it('is absent while no benchmark runs', () => {
    render(<BenchmarkOverlay />)
    expect(document.querySelector('.bench-progress')).toBeNull()
    expect(document.querySelector('.bench-report')).toBeNull()
  })

  it('names the running config, the route section and the time left, in both languages', () => {
    render(<BenchmarkOverlay />)
    act(() => useUi.getState().setBenchProgress(progress))
    expect(document.querySelector('.bench-progress h3')?.textContent).toBe(en.benchmark.title)
    expect(document.querySelector('.bench-config')?.textContent).toBe(en.benchmark.config('ssao-off', 3, 10))
    expect(document.querySelector('.bench-phase')?.textContent).toBe(
      en.benchmark.phase(en.benchmark.phases.desertStanding),
    )
    expect(document.querySelector('.bench-remaining')?.textContent).toBe(en.benchmark.remaining('1:05'))
    expect(document.querySelector('.bench-abort-hint')?.textContent).toBe(en.benchmark.abortHint)
    // The progress bar tracks the fixed frame count.
    expect((document.querySelector('.bench-bar-fill') as HTMLElement).style.width).toBe('30%')
    act(() => useLocale.getState().setLang('de'))
    expect(document.querySelector('.bench-progress h3')?.textContent).toBe(de.benchmark.title)
    expect(document.querySelector('.bench-phase')?.textContent).toBe(
      de.benchmark.phase(de.benchmark.phases.desertStanding),
    )
  })

  it('labels diagnosis progress, probe count and the saved report', () => {
    render(<BenchmarkOverlay />)
    act(() => useUi.getState().setBenchProgress({ ...progress, diagnosis: true }))
    expect(document.querySelector('.bench-progress h3')?.textContent).toBe(en.benchmark.diagnosisTitle)
    expect(document.querySelector('.bench-config')?.textContent).toBe(en.benchmark.diagnosisProbe('ssao-off', 3, 10))
    act(() => useUi.getState().setBenchReport({ ...reportFile(), diagnosis: true, recovered: true }))
    expect(document.querySelector('.bench-report h3')?.textContent).toBe(en.benchmark.diagnosisCheckpoint)
  })

  it('labels the discarded warm-up pass instead of a config', () => {
    render(<BenchmarkOverlay />)
    act(() => useUi.getState().setBenchProgress({ ...progress, config: null }))
    expect(document.querySelector('.bench-config')?.textContent).toBe(en.benchmark.warmup)
  })

  it('shows the report digest with download, copy and close controls', () => {
    render(<BenchmarkOverlay />)
    act(() => useUi.getState().setBenchReport(reportFile()))
    expect(document.querySelector('.bench-report h3')?.textContent).toBe(en.benchmark.doneTitle)
    expect(document.querySelector('.bench-summary')?.textContent).toBe('line one\nline two')
    expect(document.querySelector('.bench-download')?.textContent).toBe(en.benchmark.download)
    expect(document.querySelector('.bench-copy')?.textContent).toBe(en.benchmark.copy)
    expect(document.querySelector('.bench-close')?.textContent).toBe(en.benchmark.close)
    expect(document.querySelector('.bench-aborted')).toBeNull()
    act(() => useUi.getState().setBenchReport(reportFile(true)))
    expect(document.querySelector('.bench-aborted')?.textContent).toBe(en.benchmark.abortedNote)
  })

  it('an INVALID run names its reason instead of the aborted note and the headline, in both languages', () => {
    const reason = 'GPU device lost (reason: unknown; Instance dropped)'
    render(<BenchmarkOverlay />)
    act(() => useUi.getState().setBenchReport({ ...reportFile(true), invalidReason: reason }))
    expect(document.querySelector('.bench-invalid')?.textContent).toBe(en.benchmark.invalidNote(reason))
    expect(document.querySelector('.bench-headline')).toBeNull()
    expect(document.querySelectorAll('.bench-aborted')).toHaveLength(1)
    act(() => useLocale.getState().setLang('de'))
    expect(document.querySelector('.bench-invalid')?.textContent).toBe(de.benchmark.invalidNote(reason))
  })

  it('the INVALID note leaves the cause to the supplied reason, claiming no device failure itself', () => {
    // A phase with zero draw calls invalidates the run without proving that
    // the graphics device stopped.
    const reason = 'a measured phase drew nothing (0 draw calls)'
    for (const strings of [en, de]) {
      const note = strings.benchmark.invalidNote(reason)
      expect(note).toContain(reason)
      expect(note.replace(reason, '')).not.toMatch(/device|Grafikger|stopped|aufgehört/i)
    }
  })

  it('names the trustworthy series — GPU where measured, in both languages', () => {
    render(<BenchmarkOverlay />)
    act(() => useUi.getState().setBenchReport(reportFile()))
    expect(document.querySelector('.bench-headline')?.textContent).toBe(en.benchmark.headline.gpu)
    act(() => useLocale.getState().setLang('de'))
    expect(document.querySelector('.bench-headline')?.textContent).toBe(de.benchmark.headline.gpu)
  })

  it('says outright when GPU time is missing and the wall clock is capped', () => {
    render(<BenchmarkOverlay />)
    const reason = 'WebGL 2 backend has no timestamp queries'
    act(() => useUi.getState().setBenchReport(reportFile(false, 'cpu', reason)))
    const note = document.querySelector('.bench-headline')?.textContent ?? ''
    expect(note).toBe(en.benchmark.headline.cpu(reason))
    expect(note).toContain(reason)
    act(() => useUi.getState().setBenchReport(reportFile(false, 'wall')))
    expect(document.querySelector('.bench-headline')?.textContent).toBe(en.benchmark.headline.wall)
  })

  it('surfaces the low-preset cost ranking in the result panel, in both languages (point 293)', () => {
    render(<BenchmarkOverlay />)
    act(() => useUi.getState().setBenchReport(reportFile(false, 'gpu', '', true)))
    expect(document.querySelector('.bench-low-title')?.textContent).toBe(en.benchmark.lowProfile.title)
    const line = document.querySelector('.bench-low-dominant')?.textContent ?? ''
    expect(line).toBe(en.benchmark.lowProfile.dominatedBy('terrain 50 %, flora 30 %'))
    expect(line).toContain('terrain 50 %')
    act(() => useLocale.getState().setLang('de'))
    expect(document.querySelector('.bench-low-title')?.textContent).toBe(de.benchmark.lowProfile.title)
    expect(document.querySelector('.bench-low-dominant')?.textContent).toBe(
      de.benchmark.lowProfile.dominatedBy('terrain 50 %, flora 30 %'),
    )
  })

  it('shows no low-profile block when the report carries none', () => {
    render(<BenchmarkOverlay />)
    act(() => useUi.getState().setBenchReport(reportFile()))
    expect(document.querySelector('.bench-low-profile')).toBeNull()
  })

  it('the close button clears the report', () => {
    render(<BenchmarkOverlay />)
    act(() => useUi.getState().setBenchReport(reportFile()))
    act(() => {
      ;(document.querySelector('.bench-close') as HTMLButtonElement).click()
    })
    expect(useUi.getState().benchReport).toBeNull()
    expect(document.querySelector('.bench-report')).toBeNull()
  })
})

it('offers one media download for a saved diagnosis with captures', () => {
  render(<BenchmarkOverlay />)
  act(() => useUi.getState().setBenchReport({ ...reportFile(), diagnosis: true,
    json: JSON.stringify({ recovery: { media: [{ file: 'high/settlement-standing/sunDiscGain.png' }] } }),
  }))
  expect(document.querySelector('.bench-media')?.textContent).toBe(en.benchmark.diagnosisMedia)
  act(() => useUi.getState().setBenchReport(reportFile()))
  expect(document.querySelector('.bench-media')).toBeNull()
})

it('renders diagnosis analysis in the current locale even when the saved report is English', () => {
  const section = {
    preset: 'medium', analysisSummary: { start: 1, count: 1 },
    analysis: {
      attribution: [{
        phase: 'night-campfire',
        baselines: [{
          probe: 'medium-baseline-middle',
          shares: { over: { 10: 1 }, hitchesPerMinute: 0 },
          attribution: { byCause: { 'gpu-pass': 1 }, unattributedShare: 0, overheadMedianMs: 0.1 },
        }],
      }],
      hitches: [], hitchesUnattributed: 0, hitchFixes: [], coldCosts: [], invalidRows: [],
      followUps: {
        budgetMs: 120_000,
        planned: [{ rule: 'promising-repeat', route: 'night-campfire', probe: 'sky-last-long',
          reasonArgs: ['2.00 ms', '10.00 ms', '3'], measured: true }],
        unmeasured: [{ rule: 'winner-second-route', route: 'dense-herd', probe: 'winner-night-campfire', exclusion: 'route' }],
      },
      interactions: [{ route: 'night-campfire', pair: 'pair-a+b', complete: true, interaction: 1, additive: false }],
      environment: { drifted: false },
    },
  }
  useUi.setState({ benchReport: { ...reportFile(), diagnosis: true,
    json: JSON.stringify({ summary: ['Header', 'English digest'], sections: [section] }) } })
  render(<BenchmarkOverlay />)
  const summary = document.querySelector('.bench-summary')!
  expect(summary.textContent).toContain('follow-ups: 1 planned (1 measured)')
  act(() => useLocale.getState().setLang('de'))
  expect(summary.textContent).toContain('Nächtliches Lagerfeuer im Dorf mit bewegten Figuren · Zeitbudgets')
  expect(summary.textContent).toContain('Ursachen langsamer Bilder: GPU-Durchlauf 1')
  expect(summary.textContent).toContain('Nachmessungen: 1 geplant (1 gemessen), 1 offen')
  expect(summary.textContent).toContain('Spart 2.00 ms von 10.00 ms')
  expect(summary.textContent).toContain('Die zweite Strecke gehört nicht zu diesem Lauf')
  expect(summary.textContent).toContain('Wechselwirkung 1.00 ms')
})

it('keeps the diagnosis progress bar below 100% while one sample remains', () => {
  useUi.setState({ benchProgress: { ...progress, diagnosis: true, framesDone: 2999 } })
  render(<BenchmarkOverlay />)
  const bar = document.querySelector<HTMLElement>('.bench-bar-fill')!
  expect(bar.style.width).toBe('99%')
  act(() => useUi.setState({ benchProgress: { ...progress, diagnosis: true, framesDone: 3000 } }))
  expect(bar.style.width).toBe('100%')
})
